// 1D kesim optimizasyonu (saf fonksiyonlar, DOM yok). Tüm ölçüler mm, deterministik.
//
// Model: her parça (len + kerf) yer kaplar. Çubuk kapasitesi = stok + (kerfAfterLast ? 0 : kerf).
// Yani kerfAfterLast=true iken n parça için n kesim payı, false iken n-1 pay sayılır.
// Strateji: önce artık parçalar (ücretsiz), sonra yeni stok. Best-Fit-Decreasing + çok başlangıçlı
// (tohumlu rastgele sıralama) + çubuk eritme + stok küçültme. Skor: yeni stok uzunluğu → çubuk sayısı → artık yoğunlaşması.
//
// Stock = { id, lenMm, qty|Infinity, kind:'new'|'remnant' }   Part = { id, lenMm, qty, label? }

function rng(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pack(order, ctx) {
  const { kerf, news, rems } = ctx;
  const bars = [], unplaced = [];
  const counts = news.map(n => n.qty);
  const usedRem = new Array(rems.length).fill(false);
  const place = (bar, pc) => { bar.cuts.push(pc); bar.used += pc.lenMm + kerf; };
  for (const pc of order) {
    const sz = pc.lenMm + kerf;
    let bi = -1, best = Infinity;
    for (let i = 0; i < bars.length; i++) {
      const left = bars[i].cap - bars[i].used - sz;
      if (left >= 0 && left < best) { best = left; bi = i; }
    }
    if (bi >= 0) { place(bars[bi], pc); continue; }
    let ri = -1;
    for (let i = 0; i < rems.length; i++) if (!usedRem[i] && rems[i].cap >= sz) { ri = i; break; } // artıklar artan sıralı
    if (ri >= 0) {
      usedRem[ri] = true;
      const b = { kind: 'remnant', stockId: rems[ri].id, lenMm: rems[ri].lenMm, cap: rems[ri].cap, si: -1, cuts: [], used: 0 };
      bars.push(b); place(b, pc); continue;
    }
    let ni = -1;
    for (let i = 0; i < news.length; i++) if (counts[i] > 0 && news[i].cap >= sz && (ni < 0 || news[i].cap > news[ni].cap)) ni = i;
    if (ni >= 0) {
      counts[ni]--;
      const b = { kind: 'new', stockId: news[ni].id, lenMm: news[ni].lenMm, cap: news[ni].cap, si: ni, cuts: [], used: 0 };
      bars.push(b); place(b, pc);
    } else unplaced.push(pc);
  }
  return { bars, counts, unplaced };
}

function improve(res, ctx) {
  const { kerf, news } = ctx;
  const { bars, counts } = res;
  // 1) En az dolu yeni çubuğu boşaltıp parçaları diğer çubuklara dağıtmayı dene
  for (let again = true; again;) {
    again = false;
    const idx = bars.map((_, i) => i).filter(i => bars[i].kind === 'new').sort((a, b) => bars[a].used - bars[b].used);
    for (const i of idx) {
      const free = bars.map(x => x.cap - x.used), moves = [];
      let ok = true;
      for (const c of [...bars[i].cuts].sort((x, y) => y.lenMm - x.lenMm)) {
        const sz = c.lenMm + kerf;
        let bj = -1, best = Infinity;
        for (let j = 0; j < bars.length; j++) if (j !== i && free[j] >= sz && free[j] - sz < best) { best = free[j] - sz; bj = j; }
        if (bj < 0) { ok = false; break; }
        free[bj] -= sz; moves.push([bj, c]);
      }
      if (ok) {
        for (const [bj, c] of moves) { bars[bj].cuts.push(c); bars[bj].used += c.lenMm + kerf; }
        counts[bars[i].si]++;
        bars.splice(i, 1);
        again = true; break;
      }
    }
  }
  // 2) Stok küçültme: içeriği sığan en kısa stoğa geç
  for (const b of bars) {
    if (b.kind !== 'new') continue;
    let best = b.si;
    for (let s = 0; s < news.length; s++) {
      if (news[s].cap < b.used || news[s].cap >= news[best].cap) continue;
      if (counts[s] > 0) best = s;
    }
    if (best !== b.si) {
      counts[b.si]++; counts[best]--;
      b.si = best; b.stockId = news[best].id; b.lenMm = news[best].lenMm; b.cap = news[best].cap;
    }
  }
  return res;
}

function score(res, kerfLastAdj) {
  let newLen = 0, sq = 0;
  for (const b of res.bars) {
    if (b.kind === 'new') newLen += b.lenMm;
    const left = b.cap - b.used - 0 * kerfLastAdj;
    sq += left * left;
  }
  return [newLen, res.bars.length, -sq];
}
const better = (a, b) => { for (let i = 0; i < 3; i++) { if (a[i] !== b[i]) return a[i] < b[i]; } return false; };

export function planCuts({ parts, stocks, kerf = 3, kerfAfterLast = true, minRemnantMm = 300, iterations }) {
  kerf = Math.max(0, Number(kerf) || 0);
  const adj = kerfAfterLast ? 0 : kerf;
  const cap = L => L + adj;

  const pieces = [];
  for (const p of parts || []) {
    const q = Math.floor(p.qty);
    if (!(p.lenMm > 0) || !(q >= 1)) continue;
    for (let i = 0; i < q; i++) pieces.push({ partId: p.id, lenMm: p.lenMm, label: p.label });
  }
  const news = (stocks || []).filter(s => s.kind !== 'remnant' && s.lenMm > 0 && s.qty > 0)
    .map(s => ({ id: s.id, lenMm: s.lenMm, qty: s.qty, cap: cap(s.lenMm) }));
  const rems = [];
  for (const s of (stocks || []).filter(s => s.kind === 'remnant' && s.lenMm > 0 && s.qty > 0))
    for (let i = 0; i < Math.floor(s.qty); i++) rems.push({ id: s.id, lenMm: s.lenMm, cap: cap(s.lenMm) });
  rems.sort((a, b) => a.lenMm - b.lenMm);

  const maxCap = Math.max(0, ...news.map(n => n.cap), ...rems.map(r => r.cap));
  const shortMap = new Map();
  const addShort = (pc, reason) => {
    const k = pc.partId + '|' + reason;
    const e = shortMap.get(k) || { partId: pc.partId, lenMm: pc.lenMm, qty: 0, reason };
    e.qty++; shortMap.set(k, e);
  };
  const fit = [];
  for (const pc of pieces) (pc.lenMm + kerf > maxCap ? addShort(pc, maxCap ? 'too_long' : 'no_stock') : fit.push(pc));

  const ctx = { kerf, news, rems };
  const base = [...fit].sort((a, b) => b.lenMm - a.lenMm || (a.partId < b.partId ? -1 : 1));
  let bestRes = null, bestScore = null;
  const n = base.length;
  const iters = iterations ?? (n <= 100 ? 300 : n <= 300 ? 80 : 15);
  const rand = rng(20240607);
  for (let k = 0; k <= iters && n > 0; k++) {
    let order = base;
    if (k > 0) {
      const amp = 0.04 + 0.4 * ((k % 10) / 10);
      order = base.map(p => ({ p, key: p.lenMm * (1 + (rand() - 0.5) * amp) })).sort((a, b) => b.key - a.key).map(x => x.p);
    }
    const res = improve(pack(order, ctx), ctx);
    const sc = score(res, 0);
    if (!bestRes || better(sc, bestScore)) { bestRes = res; bestScore = sc; }
  }
  if (!bestRes) bestRes = { bars: [], counts: [], unplaced: [] };
  for (const pc of bestRes.unplaced) addShort(pc, 'no_stock');

  // ---- Çıktı ----
  const out = bestRes.bars.map(b => {
    const cuts = [...b.cuts].sort((a, c) => c.lenMm - a.lenMm).map((c, i) => ({ seq: i + 1, partId: c.partId, lenMm: c.lenMm, label: c.label }));
    const partsMm = cuts.reduce((s, c) => s + c.lenMm, 0);
    const kerfMm = kerf * (cuts.length - (kerfAfterLast ? 0 : 1));
    const usedMm = partsMm + kerfMm;
    return { stockId: b.stockId, kind: b.kind, lenMm: b.lenMm, cuts, partsMm, kerfMm, usedMm, wasteMm: b.lenMm - usedMm };
  }).sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'remnant' ? -1 : 1) || b.lenMm - a.lenMm || b.usedMm - a.usedMm);

  const stats = { newBars: 0, byStock: [], remnantsUsed: [], partsMm: 0, kerfMm: 0, wasteMm: 0, totalStockMm: 0, newStockMm: 0, reusableMm: 0, scrapMm: 0, newRemnants: [], remnantLeftovers: [], newKerfMm: 0, newScrapMm: 0, fireMm: 0, wastePct: 0, netWastePct: 0 };
  const bs = new Map(), ru = new Map();
  for (const b of out) {
    stats.partsMm += b.partsMm; stats.kerfMm += b.kerfMm; stats.wasteMm += b.wasteMm; stats.totalStockMm += b.lenMm;
    if (b.kind === 'new') {
      stats.newBars++; stats.newStockMm += b.lenMm; stats.newKerfMm += b.kerfMm;
      if (b.wasteMm < minRemnantMm) stats.newScrapMm += b.wasteMm;
      bs.set(b.lenMm, (bs.get(b.lenMm) || 0) + 1);
      if (b.wasteMm >= minRemnantMm) { stats.newRemnants.push(b.wasteMm); stats.reusableMm += b.wasteMm; } else stats.scrapMm += b.wasteMm;
    } else {
      ru.set(b.lenMm, (ru.get(b.lenMm) || 0) + 1);
      if (b.wasteMm >= minRemnantMm) { stats.remnantLeftovers.push(b.wasteMm); stats.reusableMm += b.wasteMm; } else stats.scrapMm += b.wasteMm;
    }
  }
  stats.byStock = [...bs].map(([lenMm, count]) => ({ lenMm, count })).sort((a, b) => b.lenMm - a.lenMm);
  stats.remnantsUsed = [...ru].map(([lenMm, count]) => ({ lenMm, count })).sort((a, b) => b.lenMm - a.lenMm);
  stats.newRemnants.sort((a, b) => b - a);
  stats.remnantLeftovers.sort((a, b) => b - a);
  // Fire = satın alınan (yeni) çubuklardan geri kazanılamayan kısım: kesim payı + eşik altı hurda
  stats.fireMm = stats.newKerfMm + stats.newScrapMm;
  if (stats.totalStockMm > 0) {
    stats.wastePct = stats.wasteMm / stats.totalStockMm * 100;
    stats.netWastePct = stats.scrapMm / stats.totalStockMm * 100;
  }
  return { bars: out, shortfall: [...shortMap.values()], stats };
}

/** Plan işlenince yeni artık havuzu: kullanılan artıklar düşer; yeni boylardan ve kesilen artıklardan kalan parçalar eklenir. */
export function poolAfterPlan(pool, stats) {
  const m = new Map();
  for (const x of pool) m.set(x.len, (m.get(x.len) || 0) + x.qty);
  for (const u of stats.remnantsUsed) m.set(u.lenMm, (m.get(u.lenMm) || 0) - u.count);
  for (const l of [...stats.newRemnants, ...stats.remnantLeftovers]) m.set(l, (m.get(l) || 0) + 1);
  return [...m].filter(([, qty]) => qty > 0).map(([len, qty]) => ({ len, qty })).sort((a, b) => b.len - a.len);
}

/** Aynı stok + aynı kesim dizilimine sahip çubukları gruplar (UI ve metin çıktısı için). */
export function groupBars(bars) {
  const m = new Map();
  for (const b of bars) {
    const key = b.kind + '|' + b.lenMm + '|' + b.cuts.map(c => c.lenMm).join(',');
    const g = m.get(key);
    if (g) g.count++; else m.set(key, { bar: b, count: 1 });
  }
  return [...m.values()];
}
