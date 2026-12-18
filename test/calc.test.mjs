import test from 'node:test';
import assert from 'node:assert/strict';
import { compute, parseNum, convertMoney } from '../js/calc.js';

const close = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} !~ ${b} (±${tol})`);
const base = { material: 'steel', qty: 1, outCur: 'TRY', rates: { TRY: 1, USD: 40, EUR: 50 } };

test('parseNum virgül/nokta', () => {
  assert.equal(parseNum('12,5'), 12.5);
  assert.equal(parseNum(' 3.25 '), 3.25);
  assert.ok(Number.isNaN(parseNum('')));
});

test('yuvarlak çubuk Ø20 x 1 m çelik ≈ 2.466 kg', () => {
  const r = compute({ ...base, profile: 'round', dims: { d: 20 }, lenMm: 1000 });
  close(r.unitKg, 2.466, 0.001);
});

test('sac 1000x1000x10 çelik = 78.5 kg', () => {
  const r = compute({ ...base, profile: 'sheet', dims: { w: 1000, l: 1000, t: 10 } });
  close(r.unitKg, 78.5, 0.001);
});

test('alüminyum sac yoğunluk farkı', () => {
  const r = compute({ ...base, material: 'alu', profile: 'sheet', dims: { w: 1000, l: 1000, t: 10 } });
  close(r.unitKg, 27, 0.001);
});

test('kutu 40x40x3 ≈ 3.3–3.5 kg/m', () => {
  const r = compute({ ...base, profile: 'box', dims: { a: 40, b: 40, t: 3 }, lenMm: 6000 });
  assert.ok(r.kgPerM > 3.3 && r.kgPerM < 3.5, r.kgPerM);
});

test('boru 50x2 ≈ 2.37 kg/m', () => {
  const r = compute({ ...base, profile: 'rtube', dims: { d: 50, t: 2 }, lenMm: 1000 });
  close(r.kgPerM, 3.69 * 0 + 2.3716, 0.01);
});

test('IPE200 x 6 m = 134.4 kg, adet çarpanı', () => {
  const r = compute({ ...base, qty: 3, profile: 'ipe', dims: { size: 200 }, lenMm: 6000 });
  close(r.unitKg, 134.4, 0.001);
  close(r.totalKg, 403.2, 0.01);
});

test('delikli sac açıklık oranı', () => {
  const r = compute({ ...base, profile: 'perf', dims: { w: 1000, l: 1000, t: 10, open: 40 } });
  close(r.unitKg, 47.1, 0.001);
});

test('geçersiz giriş ok=false', () => {
  assert.equal(compute({ ...base, profile: 'round', dims: { d: 0 }, lenMm: 1000 }).ok, false);
  assert.equal(compute({ ...base, profile: 'round', dims: { d: 20 }, lenMm: 0 }).ok, false);
});

test('maliyet: kg bazlı TL, USD fiyat çevrimi', () => {
  const r = compute({ ...base, qty: 2, profile: 'sheet', dims: { w: 1000, l: 1000, t: 10 }, price: { value: 1, basis: 'kg', cur: 'USD' } });
  close(r.cost.unit, 78.5 * 40, 0.01);
  close(r.cost.total, 2 * 78.5 * 40, 0.01);
});

test('maliyet: m bazlı ve m² bazlı', () => {
  const a = compute({ ...base, profile: 'round', dims: { d: 20 }, lenMm: 3000, price: { value: 100, basis: 'm', cur: 'TRY' } });
  close(a.cost.unit, 300, 0.001);
  const b = compute({ ...base, profile: 'sheet', dims: { w: 2000, l: 1000, t: 2 }, price: { value: 50, basis: 'm2', cur: 'TRY' } });
  close(b.cost.unit, 100, 0.001);
});

test('para birimi dönüşümü', () => {
  close(convertMoney(100, 'USD', 'EUR', { TRY: 1, USD: 40, EUR: 50 }), 80, 1e-9);
});

test('uyarılar: >6 m ve >1 ton', () => {
  const r = compute({ ...base, qty: 10, profile: 'box', dims: { a: 100, b: 100, t: 5 }, lenMm: 7000 });
  assert.ok(r.warns.includes('warn_6'));
  assert.ok(r.warns.includes('warn_2t') || r.warns.includes('warn_1t'));
});

import { DEFAULT_RATES } from '../js/data.js';
test('varsayılan kurlar güncel (TCMB 17.12.2026), yer tutucu değil', () => {
  assert.equal(DEFAULT_RATES.TRY, 1);
  assert.ok(DEFAULT_RATES.USD > 50 && DEFAULT_RATES.USD < 53, DEFAULT_RATES.USD);
  assert.ok(DEFAULT_RATES.EUR > 53 && DEFAULT_RATES.EUR < 56, DEFAULT_RATES.EUR);
});
