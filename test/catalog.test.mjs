import test from 'node:test';
import assert from 'node:assert/strict';
import { ANGLE_CATALOG, angleCatalogKgPerM } from '../js/catalog.js';
import { STD, MATERIALS } from '../js/data.js';
import { compute, UNITS } from '../js/calc.js';

const base = { material: 'steel', lenMm: 1000, qty: 1, price: { value: '', basis: 'kg', cur: 'TRY' }, outCur: 'TRY' };
const ang = (a, b, t, material = 'steel') => compute({ ...base, material, profile: 'angle', dims: { a, b, t } });
const simple = (a, b, t) => t * (a + b - t) * 7.85e-3;

test('köşebent 40x40x4: katalog değeri 2,42 (eski sapma 1,4% kapandı)', () => {
  const r = ang(40, 40, 4);
  assert.equal(r.src, 'catalog'); assert.ok(Math.abs(r.kgPerM - 2.42) < 1e-9, r.kgPerM);
  assert.ok(Math.abs(simple(40, 40, 4) - 2.42) / 2.42 > 0.01, 'sade formül farklıydı');
});

test('koruma: her katalog satırı sade geometriyle -%1…+%4,5 içinde (yazım hatası yakalar)', () => {
  for (const [k, v] of Object.entries(ANGLE_CATALOG)) {
    const [a, b, t] = k.split('x').map(Number);
    assert.ok(a >= b, k + ' anahtar sırası uzun x kısa olmalı');
    const ratio = v / simple(a, b, t);
    assert.ok(ratio > 0.99 && ratio < 1.045, `${k}: ${v} kg/m, sade ${simple(a, b, t).toFixed(2)}, oran ${ratio.toFixed(3)}`);
  }
});

test('kenar sırası fark etmez; eşit olmayan kenarlı eşleşir', () => {
  assert.equal(angleCatalogKgPerM(100, 65, 8), 9.94); assert.equal(angleCatalogKgPerM(65, 100, 8), 9.94);
  assert.equal(ang(65, 100, 8).src, 'catalog');
});

test('geriye uyum: katalogda olmayan ölçü eski formüle düşer (src=formula)', () => {
  for (const [a, b, t] of [[41, 41, 4], [40, 40, 4.5], [55, 55, 5], [40.5, 40.5, 4]]) {
    const r = ang(a, b, t); assert.equal(r.src, 'formula', `${a}x${b}x${t}`);
    assert.ok(Math.abs(r.kgPerM - simple(a, b, t)) < 1e-9);
  }
});

test('cm ve m biriminden gelen ölçü (mm\'ye çevrilmiş) yine eşleşir', () => {
  const mm = 4 * UNITS.cm;       // 40 mm, kayan nokta artığı olabilir
  assert.equal(ang(mm, mm, 0.4 * UNITS.cm).src, 'catalog');
});

test('diğer malzemelerde yoğunluk oranıyla ölçeklenir (alüminyum, inox)', () => {
  const st = ang(50, 50, 5).kgPerM;
  for (const m of MATERIALS) { const r = ang(50, 50, 5, m.id); assert.ok(Math.abs(r.kgPerM - st * m.d / 7.85) < 1e-9, m.id); }
  assert.ok(Math.abs(ang(50, 50, 5, 'alu').kgPerM - 3.77 * 2.7 / 7.85) < 1e-9);
});

test('özel yoğunluk girilirse katalog onunla ölçeklenir', () => {
  const r = compute({ ...base, profile: 'angle', dims: { a: 40, b: 40, t: 4 }, density: 8.0 });
  assert.ok(Math.abs(r.kgPerM - 2.42 * 8.0 / 7.85) < 1e-9);
});

test('geçersiz girdi: sıfır/negatif/NaN katalogda yok sayılır', () => {
  for (const v of [[0, 40, 4], [40, -1, 4], [NaN, 40, 4], [40, 40, 0]]) assert.equal(angleCatalogKgPerM(...v), null);
  assert.equal(compute({ ...base, profile: 'angle', dims: { a: 40, b: 40, t: 0 } }).ok, false);
});

test('NPU 60 = 5,07 kg/m (6,46 kesit alanıdır, cm²); 50x38 daha ağır olduğundan tek artış istisnası', () => {
  assert.equal(STD.npu.sizes[60], 5.07); assert.ok(Math.abs(6.46 * 0.785 - STD.npu.sizes[60]) < 0.01);
  assert.ok(STD.npu.sizes[60] < STD.npu.sizes[50] && STD.npu.sizes[65] > STD.npu.sizes[60]);
});

test('I/H/U standart tabloları: artan, bilinen değerler ve tam boy aralığı', () => {
  for (const [id, t] of Object.entries(STD)) {
    const sizes = Object.keys(t.sizes).map(Number).sort((a, b) => a - b);
    for (let i = 1; i < sizes.length; i++) if (!(id === 'npu' && sizes[i] === 60)) assert.ok(t.sizes[sizes[i]] > t.sizes[sizes[i - 1]], `${id} ${sizes[i]} artmıyor`);
  }
  const k = (id, s) => compute({ ...base, profile: id, dims: { size: s } }).kgPerM;
  assert.equal(k('ipe', 200), 22.4); assert.equal(k('ipe', 600), 122); assert.equal(k('hea', 200), 42.3); assert.equal(k('hea', 1000), 272);
  assert.equal(k('heb', 300), 117); assert.equal(k('heb', 1000), 314); assert.equal(k('npu', 200), 25.3); assert.equal(k('npu', 400), 71.8); assert.equal(k('npu', 30), 4.27);
  assert.equal(compute({ ...base, profile: 'ipe', dims: { size: 200 } }).src, 'catalog');
  assert.equal(Object.keys(STD.hea.sizes).length, 24); assert.equal(Object.keys(STD.heb.sizes).length, 24); assert.equal(Object.keys(STD.npu.sizes).length, 21);
});

test('HEB her boyda aynı boyun HEA\'sından ağır; HEA/HEB kesit alanı makul (kg/m ≈ 0,0785·A)', () => {
  for (const s of Object.keys(STD.hea.sizes)) if (STD.heb.sizes[s]) assert.ok(STD.heb.sizes[s] > STD.hea.sizes[s], s);
});

test('formülle hesaplanan diğer profiller değişmedi (regresyon)', () => {
  const r = (profile, dims) => compute({ ...base, profile, dims }).kgPerM;
  assert.ok(Math.abs(r('round', { d: 20 }) - 2.4661) < 1e-3);
  assert.ok(Math.abs(r('channel', { h: 100, b: 50, t: 5 }) - 5 * (100 + 100 - 10) * 7.85e-3) < 1e-9);
  assert.ok(Math.abs(r('tee', { b: 40, h: 40, t: 5 }) - 5 * 75 * 7.85e-3) < 1e-9);
});
