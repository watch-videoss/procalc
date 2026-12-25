// Saf hesap motoru (DOM yok, Node'da test edilebilir). Tüm iç ölçüler mm.
import { MATERIALS, PROFILES, STD, STEEL_D, DEFAULT_RATES } from './data.js';
import { angleCatalogKgPerM } from './catalog.js';

export const UNITS = { mm: 1, cm: 10, m: 1000 };

const TR_THOUSANDS = /^[+-]?[1-9]\d{0,2}(?:\.\d{3})+(?:,\d*)?$/;   // 1.250 · 1.250,50 · 1.250.000
const EN_THOUSANDS = /^[+-]?[1-9]\d{0,2}(?:,\d{3})+\.\d+$/;        // 1,250.50 (iki ayırıcı birden: belirsiz değil)
/**
 * "12,5", "12.5", "1.250" (=1250) ve "1.250,50" kabul eder; geçersizse NaN.
 * dec=true: nokta her zaman ondalıktır. Binlik değer beklenmeyen alanlar için (kur, yoğunluk, kg/m, %, metre).
 */
export function parseNum(v, dec = false) {
  if (typeof v === 'number') return v;
  let s = String(v ?? '').trim().replace(/\s/g, '');
  if (!dec && TR_THOUSANDS.test(s)) s = s.replace(/\./g, '');
  else if (EN_THOUSANDS.test(s)) s = s.replace(/,/g, '');
  s = s.replace(',', '.');
  return s === '' ? NaN : Number(s);
}
/** Sayıyı giriş alanı metnine çevirir. Virgüllü yazılır ki "1.234" binlik sanılmasın. */
export const numStr = n => String(n).replace('.', ',');

const PI = Math.PI;

// Kesit alanları (mm²). Kutu profilde köşe yuvarlatması (dış 1.5t, iç 0.5t) düşülür.
export const AREA = {
  box: ({ a, b, t }) => {
    if (2 * t >= Math.min(a, b)) return a * b;
    const ro = 1.5 * t, ri = 0.5 * t;
    return a * b - (a - 2 * t) * (b - 2 * t) - (4 - PI) * (ro * ro - ri * ri);
  },
  rtube: ({ d, t }) => (2 * t >= d ? PI * d * d / 4 : PI / 4 * (d * d - (d - 2 * t) ** 2)),
  round: ({ d }) => PI * d * d / 4,
  square: ({ a }) => a * a,
  rect: ({ a, b }) => a * b,
  flat: ({ a, t }) => a * t,
  hex: ({ a }) => Math.sqrt(3) / 2 * a * a,
  angle: ({ a, b, t }) => t * (a + b - t),
  channel: ({ h, b, t }) => t * (h + 2 * b - 2 * t),
  tee: ({ b, h, t }) => t * (b + h - t),
};

export function getProfile(id) { return PROFILES.find(p => p.id === id); }
export function getMaterial(id) { return MATERIALS.find(m => m.id === id); }

/** Para birimi dönüşümü; rates = 1 birim kaç TRY. */
export function convertMoney(v, from, to, rates = DEFAULT_RATES) {
  return v * (rates[from] ?? 1) / (rates[to] ?? 1);
}

/**
 * inp: { profile, material, density?, dims:{k:mm|%|size}, lenMm, qty, price?:{value,basis,cur}, outCur, rates }
 * dönüş: { ok, unitKg, totalKg, kgPerM, pieceLenM, totalLenM, areaM2, cost?:{unit,total,cur}, warns:[] }
 */
export function compute(inp) {
  const p = getProfile(inp.profile);
  const mat = getMaterial(inp.material);
  const bad = { ok: false, warns: [] };
  if (!p || !mat) return bad;
  const d = inp.density > 0 ? inp.density : mat.d;
  const qty = Math.max(0, Math.floor(inp.qty || 0));
  const dims = inp.dims || {};
  const out = { ok: true, warns: [], kgPerM: null, areaM2: null };
  let unitKg, pieceLenMm;

  if (p.kind === 'lin' || p.kind === 'std') {
    const L = inp.lenMm;
    if (!(L > 0)) return bad;
    if (p.kind === 'lin') {
      for (const fd of p.fields) if (!(dims[fd.k] > 0)) return bad;
      const area = AREA[p.id](dims);
      if (!(area > 0)) return bad;
      // Önce katalog (yarıçaplı gerçek değer), eşleşme yoksa sade geometri formülü
      const cat = p.id === 'angle' ? angleCatalogKgPerM(dims.a, dims.b, dims.t) : null;
      out.kgPerM = cat != null ? cat * d / STEEL_D : area * d * 1e-3;
      out.src = cat != null ? 'catalog' : 'formula';
    } else {
      const base = STD[p.std].sizes[dims.size];
      if (!base) return bad;
      out.kgPerM = base * d / STEEL_D;
      out.src = 'catalog';
    }
    unitKg = out.kgPerM * L / 1000;
    pieceLenMm = L;
  } else if (p.kind === 'plate') {
    const { w, l, t } = dims;
    if (!(w > 0 && l > 0 && t > 0)) return bad;
    let vol = w * l * t;
    if (p.id === 'perf') {
      const o = dims.open;
      if (!(o >= 0 && o < 100)) return bad;
      vol *= 1 - o / 100;
    }
    unitKg = vol * d * 1e-6;
    out.areaM2 = w * l / 1e6;
    pieceLenMm = Math.max(w, l);
  } else { // mesh
    const { w, l, d: wd, p: pitch } = dims;
    if (!(w > 0 && l > 0 && wd > 0 && pitch > 0)) return bad;
    const n1 = Math.floor(w / pitch) + 1, n2 = Math.floor(l / pitch) + 1;
    const vol = (n1 * l + n2 * w) * PI * wd * wd / 4;
    unitKg = vol * d * 1e-6;
    out.areaM2 = w * l / 1e6;
    pieceLenMm = Math.max(w, l);
  }

  out.unitKg = unitKg;
  out.totalKg = unitKg * qty;
  out.pieceLenM = pieceLenMm / 1000;
  out.totalLenM = out.pieceLenM * qty;
  out.qty = qty;

  // Maliyet
  const pr = inp.price;
  const price = pr ? parseNum(pr.value) : NaN;
  if (price >= 0 && isFinite(price)) {
    const rates = inp.rates || DEFAULT_RATES;
    const cur = inp.outCur || 'TRY';
    let basis = pr.basis;
    if (basis === 'm2' && out.areaM2 == null) basis = 'kg';
    if (basis === 'm' && out.areaM2 != null) basis = 'kg';
    const base = convertMoney(price, pr.cur || 'TRY', cur, rates);
    const unit = basis === 'kg' ? base * unitKg
      : basis === 'm' ? base * out.pieceLenM
      : basis === 'm2' ? base * out.areaM2
      : base;
    out.cost = { unit, total: unit * qty, cur };
  }

  if (out.pieceLenM > 12) out.warns.push('warn_12');
  else if (out.pieceLenM > 6) out.warns.push('warn_6');
  if (out.totalKg > 2000) out.warns.push('warn_2t');
  else if (out.totalKg > 1000) out.warns.push('warn_1t');
  return out;
}

/** Sayı biçimlendirme (yerel ayara göre). */
export function fmt(n, dec = 2, lang = 'tr') {
  if (n == null || !isFinite(n)) return '—';
  return new Intl.NumberFormat(lang === 'tr' ? 'tr-TR' : 'en-US', { maximumFractionDigits: dec, minimumFractionDigits: 0 }).format(n);
}
