// Teklif hesabı (saf, DOM yok).
// Sıra: kalem maliyetleri + işçilik + nakliye = ham maliyet → marj % (her satıra uygulanır, böylece
// müşteri görünümü marjı göstermeden toplamı tutar) → iskonto % → KDV % → genel toplam.
// Quote = { id, no, ts, cur, customer, validDays, items:[{label, qty, unitCost, cur, unitKg}],
//           labor, shipping, marginPct, discountPct, vatPct, notes }
import { convertMoney, parseNum } from './calc.js';

export const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const num = (v, dec) => { const n = parseNum(v, dec); return Number.isFinite(n) ? n : 0; };
const sum = a => a.reduce((s, x) => s + x, 0);

export function calcQuote(q, rates, cur = q.cur || 'TRY') {
  const m = Math.max(0, num(q.marginPct, true)) / 100;
  const lines = (q.items || []).map(it => {
    const qty = Math.max(0, num(it.qty));
    const cost = r2(convertMoney(num(it.unitCost) * qty, it.cur || cur, cur, rates));
    const sell = r2(cost * (1 + m));
    return { label: it.label, qty, cost, sell, unitSell: qty > 0 ? r2(sell / qty) : 0, kg: num(it.unitKg) * qty, priced: num(it.unitCost) > 0 };
  });
  const extras = [];
  for (const key of ['labor', 'shipping']) {
    const cost = r2(Math.max(0, num(q[key])));
    if (cost > 0) extras.push({ key, cost, sell: r2(cost * (1 + m)) });
  }
  const materialCost = r2(sum(lines.map(l => l.cost)));
  // Fire (kesim kaybı): ham maliyete girer, marj uygulanır. fireShow=false ise müşteri görünümünde
  // ayrı satır olmaz; satış tutarı kalemlere maliyetleriyle orantılı dağıtılır (toplam değişmez).
  const fireCost = r2(Math.max(0, num(q.fire)));
  const fireSell = r2(fireCost * (1 + m));
  let fireShown = false;
  if (fireCost > 0) {
    if (q.fireShow || materialCost <= 0) { extras.push({ key: 'fire', cost: fireCost, sell: fireSell }); fireShown = true; }
    else {
      let left = fireSell;
      const costed = lines.filter(l => l.cost > 0);
      costed.forEach((l, i) => {
        const share = i === costed.length - 1 ? left : r2(fireSell * l.cost / materialCost);
        left = r2(left - share); l.sell = r2(l.sell + share); l.unitSell = l.qty > 0 ? r2(l.sell / l.qty) : 0;
      });
    }
  }
  const baseCost = r2(materialCost + sum(extras.filter(e => e.key !== 'fire').map(e => e.cost)) + fireCost);
  const priced = r2(sum(lines.map(l => l.sell)) + sum(extras.map(e => e.sell)));
  const marginAmt = r2(priced - baseCost);
  const dPct = Math.min(100, Math.max(0, num(q.discountPct, true)));
  const discount = r2(priced * dPct / 100);
  const net = r2(priced - discount);
  const vatPct = Math.max(0, num(q.vatPct, true));
  const vat = r2(net * vatPct / 100);
  const total = r2(net + vat);
  const profit = r2(net - baseCost);
  return { cur, lines, extras, materialCost, fireCost, fireShown, baseCost, priced, marginAmt, discountPct: dPct, discount, net, vatPct, vat, total, profit,
    profitPct: net > 0 ? profit / net * 100 : 0, totalKg: sum(lines.map(l => l.kg)) };
}

const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
/** PC-YYYYMMDD-### */
export const quoteNo = (date, n) => `PC-${ymd(date)}-${String(n).padStart(3, '0')}`;
export const validUntil = (ts, days) => new Date(ts + Math.max(0, num(days)) * 86400000);
