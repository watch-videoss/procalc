// Usta denetimi: giriş doğrulama ve müşteri çıktısı sızıntı kontrolü. Saf mantık (DOM yok), hesap motoruna dokunmaz.
// Her bulgu: { lvl: 'err' | 'warn' | 'hint', code, f?, x? }. err = sonuç güvenilmez (gösterme/engelle), warn = uyar, hint = alan boş.
import { PROFILES } from './data.js';

const fin = v => typeof v === 'number' && Number.isFinite(v);
const num = v => (typeof v === 'number' ? v : (String(v ?? '').trim() === '' ? NaN : Number(String(v).trim().replace(/\s/g, '').replace(',', '.'))));
const MAX_MM = 20000;      // tek ölçü için makul üst sınır (20 m)
const MAX_QTY = 100000;

/** inp: app.buildInput() çıktısı ({ profile, dims, lenMm, qty, price:{value,cur}, outCur, rates }). */
export function validateCalc(inp) {
  const out = [], p = PROFILES.find(x => x.id === inp.profile);
  if (!p) return out;
  const add = (lvl, code, f, x) => out.push({ lvl, code, f, x });
  const d = inp.dims || {};
  const pos = {};                                 // geçerli (pozitif, sonlu) değerler: ilişki kontrolleri için
  if (p.kind === 'std') {
    if (!(d.size > 0)) add('hint', 'g_missing', 'size');
  } else {
    for (const fd of p.fields) {
      const v = d[fd.k];
      if (!fin(v)) { add('hint', 'g_missing', fd.k); continue; }
      if (v < 0) { add('err', 'g_neg', fd.k); continue; }
      if (fd.pct) { if (v >= 100) add('err', 'g_open', fd.k); continue; }       // delik oranı %0 olabilir, %100 olamaz
      if (v === 0) { add('err', 'g_zero', fd.k); continue; }
      if (v > MAX_MM) add('warn', 'g_huge', fd.k);
      pos[fd.k] = v;
    }
    const { a, b, t, d: dia, h } = pos;
    switch (p.id) {
      case 'box': if (t && a && b && 2 * t >= Math.min(a, b)) add('err', 'g_wall_box', 't'); break;
      case 'rtube': if (t && dia && 2 * t >= dia) add('err', 'g_wall_tube', 't'); break;
      case 'angle': if (t && a && b && t >= Math.min(a, b)) add('err', 'g_wall_angle', 't'); break;
      case 'channel': if (t && h && b && (2 * t >= h || t >= b)) add('err', 'g_wall_channel', 't'); break;
      case 'tee': if (t && b && h && (t >= b || t >= h)) add('err', 'g_wall_tee', 't'); break;
      case 'flat': if (t && a && t > a) add('warn', 'g_flat_thick', 't'); break;
      case 'mesh': if (pos.d && pos.p && pos.d >= pos.p) add('err', 'g_mesh', 'd'); break;
    }
  }
  if (p.kind === 'lin' || p.kind === 'std') {
    const L = inp.lenMm;
    if (!fin(L)) add('hint', 'g_missing', 'len');
    else if (L < 0) add('err', 'g_neg', 'len');
    else if (L === 0) add('err', 'g_zero', 'len');
    else if (L > MAX_MM) add('warn', 'g_huge', 'len');
  }
  const q = inp.qty;
  if (!fin(q)) add('hint', 'g_missing', 'qty');
  else if (q < 1) add('err', 'g_qty', 'qty');
  else if (!Number.isInteger(q)) add('warn', 'g_qty_frac', 'qty', Math.floor(q));
  else if (q > MAX_QTY) add('warn', 'g_qty_big', 'qty');
  const price = num(inp.price?.value);
  if (String(inp.price?.value ?? '').trim() !== '' && !fin(price)) add('err', 'g_price_nan', 'price');
  else if (fin(price) && price < 0) add('err', 'g_price_neg', 'price');
  else if (fin(price) && price > 0) {
    for (const c of new Set([inp.price?.cur || 'TRY', inp.outCur || 'TRY'])) if (c !== 'TRY' && !(inp.rates?.[c] > 0)) add('err', 'g_rate', 'rate', c);
  }
  return out;
}

/** Ayarlar kur alanı: { USD, EUR } değerleri sıfırdan büyük sonlu sayı olmalı. */
export function validateRates(rates) {
  const out = [];
  for (const c of ['USD', 'EUR']) if (!(rates?.[c] > 0) || !fin(Number(rates[c]))) out.push({ lvl: 'err', code: 'g_rate', f: 'rate', x: c });
  return out;
}

/** Teklif ayarları ve kalemleri. q: Quote nesnesi (alanlar metin olabilir). */
export function validateQuote(q, rates) {
  const out = [], add = (lvl, code, f, x) => out.push({ lvl, code, f, x });
  const v = k => num(q[k]);
  q.items.forEach((it, i) => {
    const qty = num(it.qty), cost = num(it.unitCost);
    if (String(it.qty ?? '').trim() !== '' && !(qty > 0)) add('err', 'g_q_qty', 'qty', i + 1);
    if (String(it.unitCost ?? '').trim() !== '' && !(cost >= 0)) add('err', 'g_q_cost', 'unitCost', i + 1);
  });
  for (const k of ['labor', 'shipping', 'fire']) if (String(q[k] ?? '').trim() !== '' && !(v(k) >= 0)) add('err', 'g_q_neg', k);
  if (String(q.marginPct ?? '').trim() !== '' && !fin(v('marginPct'))) add('err', 'g_q_pct', 'marginPct');
  else if (v('marginPct') < 0) add('warn', 'g_margin_neg', 'marginPct');
  if (String(q.discountPct ?? '').trim() !== '' && !(v('discountPct') >= 0 && v('discountPct') <= 100)) add('err', 'g_discount', 'discountPct');
  if (String(q.vatPct ?? '').trim() !== '' && !(v('vatPct') >= 0 && v('vatPct') <= 100)) add('err', 'g_vat', 'vatPct');
  if (String(q.validDays ?? '').trim() !== '' && !(v('validDays') >= 0)) add('err', 'g_valid', 'validDays');
  const curs = new Set([q.cur, ...q.items.map(i => i.cur)].filter(c => c && c !== 'TRY'));
  for (const c of curs) if (!(rates?.[c] > 0)) add('err', 'g_rate', 'rate', c);
  return out;
}

// ---------- Müşteri çıktısı sızıntı kontrolü ----------
// Müşteri metninde (kalem adı, not, müşteri/firma adı dahil) iç bilgi ihtimali: yasak sözcük veya iç tutar.
// Tam sözcük eşleşmesi: "Marjinal", "Marginal", "Alış Ticaret", "Karşılama", "Kar Metal" yanlış alarm vermez.
// kâr (şapkalı) her çekimiyle; kar yalnız "kar payı/oranı/marjı…", "net/brüt kar", "kar:", "kar %", "kar 200" bağlamında.
const WORDS = new RegExp('(^|[^\\p{L}])(' + [
  'maliyet\\p{L}*', 'marj(?:ı|ın|ım|ımız|lar)?', 'kâr\\p{L}*', 'cost\\p{L}*', 'margins?', 'profit(?:s|ability)?', 'markup', 'iç görünüm',
  'al[ıi][sş](?=\\s*[:=]?\\s*\\d|\\s+(?:fiyat|maliyet|tutar|bedel))',
  '(?:net|brüt|brut)\\s+kar(?:ı|ın|ım)?',
  'kar(?=\\s+(?:payı|payım|oranı|marjı|tutarı|yüzdesi)|\\s*[:=%]|\\s*\\d)',
].join('|') + ')(?=[^\\p{L}]|$)', 'giu');

function numberCandidates(tok) {
  const c = new Set();
  const hasDot = tok.includes('.'), hasCom = tok.includes(',');
  const toNum = s => Number(s);
  if (hasDot && hasCom) {
    const dec = tok.lastIndexOf('.') > tok.lastIndexOf(',') ? '.' : ',', th = dec === '.' ? ',' : '.';
    c.add(toNum(tok.split(th).join('').replace(dec, '.')));
  } else if (hasDot || hasCom) {
    const sep = hasDot ? '.' : ',', parts = tok.split(sep);
    c.add(toNum(parts.join('')));                                                    // binlik ayırıcı varsayımı
    if (parts.length === 2) c.add(toNum(parts[0] + '.' + parts[1]));                 // ondalık varsayımı
  } else c.add(toNum(tok));
  return [...c].filter(n => Number.isFinite(n));
}

/**
 * text: müşteriye giden tüm metin. costAmounts: iç tutarlar (maliyet, marj, kâr...). visibleAmounts: müşterinin görmesi normal tutarlar.
 * Dönüş: { words: [...], numbers: [...] }. İç tutar yalnız görünür tutarlardan biriyle çakışmıyorsa ve ≥ 10 ise sayılır
 * (marj %0 iken maliyet = satış fiyatı olabilir; bu sızıntı değildir).
 */
export function leakCheck(text, costAmounts = [], visibleAmounts = []) {
  const words = [], numbers = [], s = String(text ?? '');
  for (const m of s.matchAll(WORDS)) { const w = m[2].toLowerCase(); if (!words.includes(w)) words.push(w); }
  const close = (a, b) => Math.abs(a - b) < 0.005;
  const secret = costAmounts.filter(c => fin(c) && c >= 10 && !visibleAmounts.some(v => close(v, c)));
  for (const m of s.matchAll(/\d+(?:[.,]\d+)*/g)) {
    if (numberCandidates(m[0]).some(n => secret.some(c => close(n, c))) && !numbers.includes(m[0])) numbers.push(m[0]);
  }
  return { words, numbers, any: words.length > 0 || numbers.length > 0 };
}
