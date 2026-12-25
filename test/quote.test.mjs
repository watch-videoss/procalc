import test from 'node:test';
import assert from 'node:assert/strict';
import { calcQuote, quoteNo, validUntil, r2 } from '../js/quote.js';

const R = { TRY: 1, USD: 40, EUR: 50 };
const base = { cur: 'TRY', items: [{ label: 'a', qty: '2', unitCost: '100', cur: 'TRY', unitKg: 3 }], labor: '', shipping: '', marginPct: '', discountPct: '', vatPct: '20' };
const close = (a, b) => assert.ok(Math.abs(a - b) < 0.005, `${a} != ${b}`);

test('yalnız KDV: 200 → 240', () => {
  const c = calcQuote(base, R);
  assert.equal(c.materialCost, 200); assert.equal(c.vat, 40); assert.equal(c.total, 240); assert.equal(c.profit, 0);
});

test('tam kombinasyon: işçilik 50, nakliye 30, marj %10, iskonto %5, KDV %20', () => {
  const c = calcQuote({ ...base, labor: '50', shipping: '30', marginPct: '10', discountPct: '5' }, R);
  assert.equal(c.baseCost, 280);
  assert.equal(c.priced, 308);
  assert.equal(c.marginAmt, 28);
  close(c.discount, 15.4); close(c.net, 292.6); close(c.vat, 58.52); close(c.total, 351.12); close(c.profit, 12.6);
  close(c.profitPct, 12.6 / 292.6 * 100);
});

test('müşteri satırları toplamı = satış tutarı (marj gizli, tutarlı)', () => {
  const q = { ...base, items: [{ label: 'x', qty: '3', unitCost: '33.33', cur: 'TRY' }, { label: 'y', qty: '7', unitCost: '12.57', cur: 'TRY' }], labor: '17.77', shipping: '9.99', marginPct: '13.3' };
  const c = calcQuote(q, R);
  const lineSum = r2(c.lines.reduce((s, l) => s + l.sell, 0) + c.extras.reduce((s, e) => s + e.sell, 0));
  assert.equal(lineSum, c.priced);
  assert.equal(r2(c.net + c.vat), c.total);
});

test('para birimi: 10 USD kalem TL teklifte 400', () => {
  const c = calcQuote({ ...base, items: [{ label: 'u', qty: '1', unitCost: '10', cur: 'USD' }], vatPct: '0' }, R);
  assert.equal(c.total, 400);
});

test('teklif EUR, kalem TRY', () => {
  const c = calcQuote({ ...base, cur: 'EUR', items: [{ label: 'u', qty: '1', unitCost: '500', cur: 'TRY' }], vatPct: '0' }, R);
  assert.equal(c.total, 10);
});

test('boş teklif sıfırlar', () => {
  const c = calcQuote({ ...base, items: [] }, R);
  assert.equal(c.total, 0); assert.equal(c.profitPct, 0);
});

test('iskonto %100 ile sınırlanır, negatif girişler 0', () => {
  const c = calcQuote({ ...base, discountPct: '150', marginPct: '-5', labor: '-10' }, R);
  assert.equal(c.net, 0); assert.equal(c.total, 0); assert.equal(c.extras.length, 0);
});

test('virgüllü sayı ve ağırlık', () => {
  const c = calcQuote({ ...base, items: [{ label: 'k', qty: '4', unitCost: '12,5', cur: 'TRY', unitKg: 2.5 }] }, R);
  assert.equal(c.materialCost, 50); assert.equal(c.totalKg, 10);
});

test('fiyatsız kalem işaretlenir', () => {
  const c = calcQuote({ ...base, items: [{ label: 'k', qty: '1', unitCost: '', cur: 'TRY' }] }, R);
  assert.equal(c.lines[0].priced, false);
});

test('teklif no ve geçerlilik tarihi', () => {
  assert.equal(quoteNo(new Date(2026, 11, 17), 7), 'PC-20261217-007');
  const d = validUntil(new Date(2026, 11, 17, 12).getTime(), '15');
  assert.equal(d.getDate(), 1); assert.equal(d.getMonth(), 0);
});

test('fire: ayrı satır ve gizli (dağıtılmış) modda toplam aynı, maliyet fire içerir', () => {
  const q = { ...base, items: [{ label: 'a', qty: '2', unitCost: '100', cur: 'TRY' }], fire: '20', marginPct: '10' };
  const shown = calcQuote({ ...q, fireShow: true }, R);
  const hidden = calcQuote({ ...q, fireShow: false }, R);
  assert.equal(shown.baseCost, 220); assert.equal(hidden.baseCost, 220);
  assert.equal(shown.priced, 242); assert.equal(hidden.priced, 242);
  assert.equal(shown.total, hidden.total);
  assert.ok(shown.extras.some(e => e.key === 'fire') && shown.fireShown);
  assert.ok(!hidden.extras.some(e => e.key === 'fire') && !hidden.fireShown);
  assert.equal(hidden.lines[0].sell, 242);        // 220 + 22 dağıtıldı
  assert.equal(hidden.fireCost, 20);
});

test('fire dağıtımı kuruş kaybetmez (3 kalem, tuhaf oranlar)', () => {
  const q = { ...base, items: [{ label: 'a', qty: '3', unitCost: '33.33', cur: 'TRY' }, { label: 'b', qty: '7', unitCost: '12.57', cur: 'TRY' }, { label: 'c', qty: '1', unitCost: '5.55', cur: 'TRY' }], fire: '37.77', marginPct: '13.3', labor: '9.99' };
  const h = calcQuote({ ...q, fireShow: false }, R), s = calcQuote({ ...q, fireShow: true }, R);
  assert.equal(h.priced, s.priced);
  assert.equal(r2(h.lines.reduce((a, l) => a + l.sell, 0) + h.extras.reduce((a, e) => a + e.sell, 0)), h.priced);
});

test('kalem yokken fire ayrı satır olarak gösterilir', () => {
  const c = calcQuote({ ...base, items: [], fire: '50', fireShow: false }, R);
  assert.equal(c.fireShown, true); assert.equal(c.priced, 50);
});

test('negatif/boş fire yok sayılır', () => {
  assert.equal(calcQuote({ ...base, fire: '-5' }, R).fireCost, 0);
  assert.equal(calcQuote({ ...base, fire: '' }, R).total, 240);
});

test('fire iç görünümde kâr hesabını düşürür', () => {
  const noFire = calcQuote({ ...base, marginPct: '10' }, R);
  const withFire = calcQuote({ ...base, marginPct: '10', fire: '20' }, R);
  assert.ok(withFire.baseCost > noFire.baseCost);
  assert.ok(withFire.priced > noFire.priced);       // marjlı satış fire'ı taşır
});

test('binlik noktalı tutar ve ondalık noktalı yüzde', () => {
  const c = calcQuote({ ...base, items: [{ label: 'a', qty: '2', unitCost: '1.250,50', cur: 'TRY' }], labor: '1.500', marginPct: '12.125', vatPct: '0' }, R);
  assert.equal(c.materialCost, 2501); assert.equal(c.baseCost, 4001); close(c.total, 2804.25 + 1681.88);
});
