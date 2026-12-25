import test from 'node:test';
import assert from 'node:assert/strict';
import { planCuts, groupBars, poolAfterPlan } from '../js/cutting.js';

const S6 = [{ id: 's', lenMm: 6000, qty: Infinity, kind: 'new' }];
const P = (...a) => a.map(([lenMm, qty], i) => ({ id: 'p' + i, lenMm, qty }));

test('kerf dahil: 1990×3 → 1 boy, 2000×3 → 2 boy (6000 + kerf sığmaz)', () => {
  assert.equal(planCuts({ parts: P([1990, 3]), stocks: S6, kerf: 3 }).stats.newBars, 1);
  assert.equal(planCuts({ parts: P([2000, 3]), stocks: S6, kerf: 3 }).stats.newBars, 2);
  assert.equal(planCuts({ parts: P([2000, 3]), stocks: S6, kerf: 0 }).stats.newBars, 1);
});

test('son kesimde pay sayılmama seçeneği', () => {
  assert.equal(planCuts({ parts: P([1998, 3]), stocks: S6, kerf: 3, kerfAfterLast: true }).stats.newBars, 2);
  const r = planCuts({ parts: P([1998, 3]), stocks: S6, kerf: 3, kerfAfterLast: false });
  assert.equal(r.stats.newBars, 1);
  assert.equal(r.bars[0].wasteMm, 0);
  assert.equal(r.bars[0].kerfMm, 6);
});

test('artık önceliği: parça artığa gider, yeni boy açılmaz', () => {
  const r = planCuts({ parts: P([2000, 1]), kerf: 3, stocks: [...S6, { id: 'r', lenMm: 2500, qty: 1, kind: 'remnant' }] });
  assert.equal(r.stats.newBars, 0);
  assert.equal(r.bars[0].kind, 'remnant');
  assert.deepEqual(r.stats.remnantsUsed, [{ lenMm: 2500, count: 1 }]);
});

test('artık: en küçük yeterli artık seçilir', () => {
  const r = planCuts({ parts: P([1000, 1]), kerf: 0, stocks: [{ id: 'a', lenMm: 3000, qty: 1, kind: 'remnant' }, { id: 'b', lenMm: 1200, qty: 1, kind: 'remnant' }, ...S6] });
  assert.equal(r.bars[0].lenMm, 1200);
});

test('stoktan uzun parça → shortfall too_long', () => {
  const r = planCuts({ parts: P([7000, 2], [1000, 1]), stocks: S6, kerf: 3 });
  assert.deepEqual(r.shortfall, [{ partId: 'p0', lenMm: 7000, qty: 2, reason: 'too_long' }]);
  assert.equal(r.stats.newBars, 1);
});

test('sınırlı stok biterse shortfall no_stock', () => {
  const r = planCuts({ parts: P([4000, 2]), kerf: 0, stocks: [{ id: 's', lenMm: 6000, qty: 1, kind: 'new' }] });
  assert.equal(r.stats.newBars, 1);
  assert.deepEqual(r.shortfall, [{ partId: 'p0', lenMm: 4000, qty: 1, reason: 'no_stock' }]);
});

test('stok yok → hepsi no_stock', () => {
  const r = planCuts({ parts: P([1000, 2]), stocks: [], kerf: 0 });
  assert.equal(r.shortfall[0].reason, 'no_stock');
  assert.equal(r.bars.length, 0);
});

test('bilinen optimum: 2500×4 + 1000×4, 6000, kerf 0 → 3 boy', () => {
  assert.equal(planCuts({ parts: P([2500, 4], [1000, 4]), stocks: S6, kerf: 0 }).stats.newBars, 3);
});

test('klasik: 4000+2000+3000+3000 → 2 boy', () => {
  assert.equal(planCuts({ parts: P([4000, 1], [2000, 1], [3000, 2]), stocks: S6, kerf: 0 }).stats.newBars, 2);
});

test('stok küçültme: 2900 parça 3000 boydan çıkar', () => {
  const r = planCuts({ parts: P([2900, 1]), kerf: 3, stocks: [{ id: 'a', lenMm: 6000, qty: Infinity, kind: 'new' }, { id: 'b', lenMm: 3000, qty: Infinity, kind: 'new' }] });
  assert.equal(r.bars[0].lenMm, 3000);
});

test('kurtarılan artık ve hurda sınıflaması', () => {
  const r = planCuts({ parts: P([2000, 1]), stocks: S6, kerf: 3, minRemnantMm: 300 });
  assert.deepEqual(r.stats.newRemnants, [3997]);
  const r2 = planCuts({ parts: P([5800, 1]), stocks: S6, kerf: 3, minRemnantMm: 300 });
  assert.deepEqual(r2.stats.newRemnants, []);
  assert.equal(r2.stats.scrapMm, 197);
});

test('deterministik', () => {
  const a = planCuts({ parts: P([1230, 7], [870, 9], [455, 12], [2100, 3]), stocks: S6, kerf: 3 });
  const b = planCuts({ parts: P([1230, 7], [870, 9], [455, 12], [2100, 3]), stocks: S6, kerf: 3 });
  assert.deepEqual(a, b);
});

test('çoklu çubuk gruplama', () => {
  const r = planCuts({ parts: P([2000, 6]), stocks: S6, kerf: 0 });
  const g = groupBars(r.bars);
  assert.equal(g.length, 1);
  assert.equal(g[0].count, 2);
});

test('rastgele 200 durumda değişmezler (kayıp parça yok, used+waste=len)', () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let c = 0; c < 200; c++) {
    const parts = Array.from({ length: 1 + Math.floor(rnd() * 6) }, (_, i) => ({ id: 'p' + i, lenMm: 100 + Math.floor(rnd() * 5000), qty: 1 + Math.floor(rnd() * 8) }));
    const stocks = [{ id: 's6', lenMm: 6000, qty: rnd() < 0.3 ? 2 : Infinity, kind: 'new' }];
    if (rnd() < 0.5) stocks.push({ id: 's3', lenMm: 3000, qty: Infinity, kind: 'new' });
    if (rnd() < 0.5) stocks.push({ id: 'r', lenMm: 400 + Math.floor(rnd() * 3000), qty: 1 + Math.floor(rnd() * 3), kind: 'remnant' });
    const kerf = [0, 2, 3, 5][Math.floor(rnd() * 4)], last = rnd() < 0.5;
    const r = planCuts({ parts, stocks, kerf, kerfAfterLast: last, iterations: 20 });
    const placed = {}, want = {};
    for (const p of parts) want[p.id] = p.qty;
    for (const b of r.bars) {
      assert.equal(b.usedMm + b.wasteMm, b.lenMm);
      assert.ok(b.wasteMm >= 0, `negatif fire ${JSON.stringify(b)}`);
      assert.equal(b.partsMm + b.kerfMm, b.usedMm);
      for (const cu of b.cuts) placed[cu.partId] = (placed[cu.partId] || 0) + 1;
    }
    for (const sf of r.shortfall) placed[sf.partId] = (placed[sf.partId] || 0) + sf.qty;
    assert.deepEqual(placed, want);
    // sınırlı stok aşılmaz
    const used6 = r.bars.filter(b => b.stockId === 's6').length;
    if (stocks[0].qty !== Infinity) assert.ok(used6 <= stocks[0].qty);
    const usedR = r.bars.filter(b => b.kind === 'remnant').length;
    const rem = stocks.find(s => s.id === 'r');
    if (rem) assert.ok(usedR <= rem.qty);
  }
});

test('kalite: optimumu bilinen (tam bölünmüş) örneklerde optimum + 1 içinde', () => {
  let seed = 11;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let c = 0; c < 40; c++) {
    const n = 2 + Math.floor(rnd() * 4), pieces = [];
    for (let b = 0; b < n; b++) {          // her 6000'lik çubuğu 2-4 parçaya tam böl
      const k = 2 + Math.floor(rnd() * 3), cuts = [];
      let left = 6000;
      for (let i = 0; i < k - 1; i++) { const v = 400 + Math.floor(rnd() * (left - 400 * (k - i))); cuts.push(v); left -= v; }
      cuts.push(left); pieces.push(...cuts);
    }
    const map = new Map(); pieces.forEach(v => map.set(v, (map.get(v) || 0) + 1));
    const parts = [...map].map(([lenMm, qty], i) => ({ id: 'p' + i, lenMm, qty }));
    const r = planCuts({ parts, stocks: S6, kerf: 0 });
    assert.ok(r.stats.newBars <= n + 1, `${r.stats.newBars} > ${n}+1`);
    assert.equal(r.shortfall.length, 0);
  }
});

test('fire istatistiği yalnız yeni çubuklar: kerf + eşik altı hurda', () => {
  // 5800 parça 6000'e: kalan 197 (<300) hurda, kerf 3 → fire 200
  const r = planCuts({ parts: P([5800, 1]), stocks: S6, kerf: 3, minRemnantMm: 300 });
  assert.equal(r.stats.newKerfMm, 3); assert.equal(r.stats.newScrapMm, 197); assert.equal(r.stats.fireMm, 200);
  // 2000 parça: kalan 3997 yeniden kullanılabilir → fire yalnız kerf
  const r2 = planCuts({ parts: P([2000, 1]), stocks: S6, kerf: 3, minRemnantMm: 300 });
  assert.equal(r2.stats.fireMm, 3);
});

test('artıktan kesilen parçanın kerfi/hurdası fire sayılmaz (ücretsiz stok)', () => {
  const r = planCuts({ parts: P([2000, 1]), kerf: 3, stocks: [...S6, { id: 'r', lenMm: 2100, qty: 1, kind: 'remnant' }] });
  assert.equal(r.stats.newBars, 0); assert.equal(r.stats.fireMm, 0);
});

test('plan işlenince artıktan kalan parça havuza döner (v18: siliniyordu)', () => {
  const pool = [{ len: 5000, qty: 2 }, { len: 800, qty: 1 }];
  const stocks = [...S6, ...pool.map((r, i) => ({ id: 'r' + i, lenMm: r.len, qty: r.qty, kind: 'remnant' }))];
  const { stats } = planCuts({ parts: P([1000, 1]), stocks, kerf: 3 });
  assert.deepEqual(stats.remnantLeftovers, [3997]); assert.deepEqual(stats.newRemnants, []);
  assert.deepEqual(poolAfterPlan(pool, stats), [{ len: 5000, qty: 1 }, { len: 3997, qty: 1 }, { len: 800, qty: 1 }]);
  assert.deepEqual(pool[0], { len: 5000, qty: 2 }, 'girdi değişmez');
});

test('artıktan kalan eşik altıysa havuza girmez; yeni boy artığı girer', () => {
  const a = planCuts({ parts: P([4800, 1]), stocks: [{ id: 'r', lenMm: 5000, qty: 1, kind: 'remnant' }], kerf: 3 });
  assert.deepEqual(poolAfterPlan([{ len: 5000, qty: 1 }], a.stats), []);
  const b = planCuts({ parts: P([2000, 1]), stocks: S6, kerf: 3 });
  assert.deepEqual(poolAfterPlan([], b.stats), [{ len: 3997, qty: 1 }]);
});
