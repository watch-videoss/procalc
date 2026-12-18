import test from 'node:test';
import assert from 'node:assert/strict';
import { validateCalc, validateRates, validateQuote, leakCheck } from '../js/guard.js';
import { calcQuote } from '../js/quote.js';
import { DEFAULT_RATES } from '../js/data.js';

const R = { TRY: 1, USD: 51.31, EUR: 54.86 };
const inp = (profile, dims, o = {}) => ({ profile, dims, lenMm: 6000, qty: 1, price: { value: '', cur: 'TRY' }, outCur: 'TRY', rates: R, ...o });
const codes = (r, lvl) => r.filter(i => !lvl || i.lvl === lvl).map(i => i.code + (i.f ? ':' + i.f : ''));

test('geçerli giriş temiz', () => {
  assert.deepEqual(validateCalc(inp('box', { a: 40, b: 40, t: 3 })), []);
  assert.deepEqual(validateCalc(inp('ipe', { size: 200 })), []);
  assert.deepEqual(validateCalc(inp('sheet', { w: 1000, l: 2000, t: 2 }, { lenMm: undefined })), []);
});

test('negatif ve sıfır ölçü hata, boş alan ipucu', () => {
  assert.deepEqual(codes(validateCalc(inp('box', { a: -40, b: 40, t: 3 })), 'err'), ['g_neg:a']);
  assert.deepEqual(codes(validateCalc(inp('box', { a: 0, b: 40, t: 3 })), 'err'), ['g_zero:a']);
  assert.deepEqual(codes(validateCalc(inp('box', { a: NaN, b: 40, t: 3 }))), ['g_missing:a']);
  assert.equal(validateCalc(inp('box', { a: NaN, b: 40, t: 3 })).every(i => i.lvl === 'hint'), true);
});

test('imkansız et kalınlığı: kutu, boru, köşebent, U, T', () => {
  assert.ok(codes(validateCalc(inp('box', { a: 40, b: 40, t: 20 })), 'err').includes('g_wall_box:t'));   // 2t = a
  assert.deepEqual(codes(validateCalc(inp('box', { a: 40, b: 40, t: 19.9 })), 'err'), []);                // sınırın hemen altı geçerli
  assert.ok(codes(validateCalc(inp('rtube', { d: 50, t: 25 })), 'err').includes('g_wall_tube:t'));
  assert.ok(codes(validateCalc(inp('angle', { a: 40, b: 40, t: 40 })), 'err').includes('g_wall_angle:t'));
  assert.ok(codes(validateCalc(inp('channel', { h: 100, b: 50, t: 50 })), 'err').includes('g_wall_channel:t'));
  assert.ok(codes(validateCalc(inp('tee', { b: 40, h: 40, t: 40 })), 'err').includes('g_wall_tee:t'));
  assert.ok(codes(validateCalc(inp('mesh', { w: 1000, l: 1000, d: 10, p: 5 }, { lenMm: undefined })), 'err').includes('g_mesh:d'));
});

test('delik oranı: %0 serbest, %100 hata; lama kalınlık>genişlik uyarı', () => {
  assert.deepEqual(codes(validateCalc(inp('perf', { w: 1000, l: 1000, t: 2, open: 0 }, { lenMm: undefined })), 'err'), []);
  assert.ok(codes(validateCalc(inp('perf', { w: 1000, l: 1000, t: 2, open: 100 }, { lenMm: undefined })), 'err').includes('g_open:open'));
  assert.ok(codes(validateCalc(inp('flat', { a: 5, t: 40 })), 'warn').includes('g_flat_thick:t'));
});

test('boy, adet, fiyat denetimi', () => {
  assert.ok(codes(validateCalc(inp('round', { d: 20 }, { lenMm: 0 })), 'err').includes('g_zero:len'));
  assert.ok(codes(validateCalc(inp('round', { d: 20 }, { lenMm: -5 })), 'err').includes('g_neg:len'));
  assert.ok(codes(validateCalc(inp('round', { d: 20 }, { lenMm: 50000 })), 'warn').includes('g_huge:len'));
  assert.ok(codes(validateCalc(inp('round', { d: 20 }, { qty: 0 })), 'err').includes('g_qty:qty'));
  assert.ok(codes(validateCalc(inp('round', { d: 20 }, { qty: -2 })), 'err').includes('g_qty:qty'));
  const fr = validateCalc(inp('round', { d: 20 }, { qty: 2.7 })).find(i => i.code === 'g_qty_frac'); assert.equal(fr.x, 2);
  assert.ok(codes(validateCalc(inp('round', { d: 20 }, { price: { value: '-3', cur: 'TRY' } })), 'err').includes('g_price_neg:price'));
  assert.ok(codes(validateCalc(inp('round', { d: 20 }, { price: { value: 'abc', cur: 'TRY' } })), 'err').includes('g_price_nan:price'));
  assert.deepEqual(codes(validateCalc(inp('round', { d: 20 }, { price: { value: '45,5', cur: 'TRY' } })), 'err'), []);   // virgüllü fiyat geçerli
});

test('kur boş/sıfır: fiyat döviz cinsindeyse hata, TRY ise gerekmez', () => {
  const bad = { ...R, USD: 0 };
  assert.ok(codes(validateCalc(inp('round', { d: 20 }, { price: { value: '10', cur: 'USD' }, rates: bad })), 'err').includes('g_rate:rate'));
  assert.ok(codes(validateCalc(inp('round', { d: 20 }, { price: { value: '10', cur: 'TRY' }, outCur: 'USD', rates: bad })), 'err').includes('g_rate:rate'));
  assert.deepEqual(codes(validateCalc(inp('round', { d: 20 }, { price: { value: '10', cur: 'TRY' }, rates: bad })), 'err'), []);
  assert.deepEqual(codes(validateCalc(inp('round', { d: 20 }, { price: { value: '', cur: 'USD' }, rates: bad })), 'err'), []);    // fiyat yoksa kur gerekmez
  assert.equal(validateRates({ TRY: 1, USD: 0, EUR: 54 }).length, 1);
  assert.equal(validateRates({ TRY: 1, USD: NaN, EUR: -1 }).length, 2);
  assert.deepEqual(validateRates(DEFAULT_RATES), []);
});

test('teklif: negatif/geçersiz alanlar', () => {
  const q = (o = {}) => ({ items: [{ qty: '2', unitCost: '100', cur: 'TRY' }], cur: 'TRY', labor: '', shipping: '', fire: '', marginPct: '10', discountPct: '', vatPct: '20', validDays: '15', ...o });
  assert.deepEqual(validateQuote(q(), R), []);
  assert.ok(codes(validateQuote(q({ items: [{ qty: '0', unitCost: '5', cur: 'TRY' }] }), R)).includes('g_q_qty:qty'));
  assert.ok(codes(validateQuote(q({ items: [{ qty: '1', unitCost: '-5', cur: 'TRY' }] }), R)).includes('g_q_cost:unitCost'));
  assert.ok(codes(validateQuote(q({ labor: '-10' }), R)).includes('g_q_neg:labor'));
  assert.ok(codes(validateQuote(q({ discountPct: '150' }), R)).includes('g_discount:discountPct'));
  assert.ok(codes(validateQuote(q({ vatPct: '-1' }), R)).includes('g_vat:vatPct'));
  assert.ok(codes(validateQuote(q({ validDays: '-3' }), R)).includes('g_valid:validDays'));
  assert.equal(validateQuote(q({ marginPct: '-5' }), R).find(i => i.code === 'g_margin_neg').lvl, 'warn');
  assert.ok(codes(validateQuote(q({ cur: 'USD' }), { ...R, USD: 0 })).includes('g_rate:rate'));
});

// ---- sızıntı ----
const quote = (o = {}) => ({ items: [{ label: 'Kutu 40x40x3', qty: '5', unitCost: '908.31', cur: 'TRY', unitKg: 0 }], cur: 'TRY', labor: '200', shipping: '', fire: '74.33', fireShow: false, marginPct: '15', discountPct: '', vatPct: '20', ...o });
const amounts = c => ({
  vis: [...c.lines.flatMap(l => [l.sell, l.unitSell]), ...c.extras.map(e => e.sell), c.priced, c.discount, c.net, c.vat, c.total],
  sec: [c.materialCost, c.fireCost, c.baseCost, c.marginAmt, c.profit, ...c.lines.flatMap(l => [l.cost, l.cost / l.qty]), ...c.extras.map(e => e.cost)],
});

test('sızıntı: yasak sözcükler (TR/EN) yakalanır, normal metin temiz', () => {
  assert.ok(leakCheck('Malzeme maliyeti 500').words.includes('maliyeti'));
  assert.ok(leakCheck('Marjımız yüzde 15').any);
  assert.ok(leakCheck('net kâr 200').words.includes('kâr'));
  assert.ok(leakCheck('purchase cost is 10 and profit high').words.length === 2);
  assert.ok(leakCheck('alış fiyatı 90').words.includes('alış'));
  for (const ok of ['Teslimat 3 iş günü', 'Kutu profil 40x40x3', 'İskonto %5, KDV %20', 'Karşılama ve kargo', 'Kâğıt ve karton']) assert.equal(leakCheck(ok).any, false, ok);
});

test('sızıntı: iç tutar (maliyet/marj/kâr) metinde geçerse yakalanır, TR ve EN biçimi', () => {
  const c = calcQuote(quote(), R, 'TRY'), { vis, sec } = amounts(c);
  assert.equal(leakCheck('Alış 908,31 TL', sec, vis).numbers.length, 1);
  assert.equal(leakCheck('cost 908.31', sec, vis).numbers.length, 1);
  assert.equal(leakCheck(`Kâr ${String(c.profit).replace('.', ',')}`, sec, vis).any, true);
  assert.equal(leakCheck('Toplam 4.541,55 TL', sec, vis).numbers.length, 1);     // malzeme maliyeti binlik biçimle
});

test('sızıntı: müşterinin görmesi normal tutar sızıntı sayılmaz (marj %0 iken maliyet=satış)', () => {
  const c0 = calcQuote(quote({ marginPct: '0', fire: '', labor: '' }), R, 'TRY'), { vis, sec } = amounts(c0);
  assert.equal(leakCheck(`Toplam ${c0.total} Tutar ${c0.priced}`, sec, vis).numbers.length, 0);
  const c = calcQuote(quote(), R, 'TRY'), a = amounts(c);
  assert.equal(leakCheck(`Genel ${String(c.total).replace('.', ',')}`, a.sec, a.vis).numbers.length, 0);
});

test('sızıntı: gerçek müşteri metni (normal teklif) temiz; 10 altı rakamlar ve tarihler çakışmaz', () => {
  const c = calcQuote(quote(), R, 'TRY'), { vis, sec } = amounts(c);
  const text = '*ProCalc* — Teklif PC-20261218-001\nKutu 40x40x3 — 5 × 1.130,04 = 5.650,19 TRY\nİşçilik: 230 TRY\nGeçerlilik tarihi: 02.01.2027\nTeslimat: 3 iş günü';
  assert.equal(leakCheck(text, sec, vis).any, false);
  assert.equal(leakCheck('', sec, vis).any, false); assert.equal(leakCheck(undefined).any, false);
});

test('sızıntı v17: marjinal/alış/marginal yanlış alarm vermez', () => {
  for (const ok of ['Marjinal Demir A.Ş.', 'Alış Ticaret Ltd', 'Alış Veriş Metal', 'Marginal Metal', 'Kar Metal San.', 'Karşılama Demir', 'Profil Kesim Atölyesi', 'Karbon çelik 3 mm', 'Alışveriş']) assert.equal(leakCheck(ok).any, false, ok);
});

test('sızıntı v17: kar / kar payı / alış tutarı yakalanır', () => {
  for (const bad of ['kar payı %15', 'Kar oranı 20', 'net kar 200', 'Brüt kar: 500', 'KAR: 50', 'kar %12', 'kar 250 TL', 'alış 908', 'Alış fiyatı 90', 'alış: 90', 'Marjımız yüzde 15', 'marj %15', 'Net kâr 200', 'margin 20%', 'purchase cost 10']) assert.equal(leakCheck(bad).any, true, bad);
  assert.ok(leakCheck('kar payı').words.includes('kar'));
});
