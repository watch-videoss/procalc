// Sesli/yazılı atölye cümlesini kalemlere ayrıştırır. Saf fonksiyonlar, DOM yok.
// Dönüş ölçüleri mm'dir. Örn: "40'a 40'a 3 kutu profil 6 metre 12 adet"
import { STD } from './data.js';
import { getProfile } from './calc.js';

const ONES = { sıfır: 0, bir: 1, iki: 2, üç: 3, dört: 4, beş: 5, altı: 6, yedi: 7, sekiz: 8, dokuz: 9 };
const TENS = { on: 10, yirmi: 20, otuz: 30, kırk: 40, elli: 50, altmış: 60, yetmiş: 70, seksen: 80, doksan: 90 };
const isNumWord = w => w in ONES || w in TENS || w === 'yüz' || w === 'bin' || w === 'yarım' || w === 'buçuk';

// Ekli sayı sözcükleri: yönelme ("kırka", "elliye") ve -lik ("yüzlük"). Açık liste: "one", "birlikte" gibi sözcükler karışmaz.
const FORMS = { sıfır: 'sıfıra', bir: 'bire birlik', iki: 'ikiye ikilik', üç: 'üçe üçlük', dört: 'dörde dörtlük', beş: 'beşe beşlik', altı: 'altıya altılık',
  yedi: 'yediye yedilik', sekiz: 'sekize sekizlik', dokuz: 'dokuza dokuzluk', on: 'ona onluk', yirmi: 'yirmiye yirmilik', otuz: 'otuza otuzluk',
  kırk: 'kırka kırklık', elli: 'elliye ellilik', altmış: 'altmışa altmışlık', yetmiş: 'yetmişe yetmişlik', seksen: 'seksene seksenlik',
  doksan: 'doksana doksanlık', yüz: 'yüze yüzlük', bin: 'bine binlik' };
const SUFFIXED = Object.fromEntries(Object.entries(FORMS).flatMap(([w, l]) => l.split(' ').map(x => [x, w])));
const alt = a => a.sort((x, y) => y.length - x.length).join('|');
const NUM_TOKEN = new RegExp(`^((?:${alt(Object.keys(FORMS))})*?)(?:(${alt(Object.keys(SUFFIXED))})|(${alt(Object.keys(FORMS))}))([,;.]?)$`);
/** Ekleri ayırır, bitişik yazımı açar: "yüzyirmiye" → "yüz yirmi |". "|" sayının bittiğini gösterir (kırka kırka üç = 40, 40, 3). */
function splitNumberWords(str) {
  return str.split(/\s+/).map(tok => {
    const m = tok.replace(/'/g, '').match(NUM_TOKEN);
    if (!m) return tok;
    const head = m[1].match(new RegExp(alt(Object.keys(FORMS)), 'g')) || [];
    return [...head, m[2] ? SUFFIXED[m[2]] : m[3], ...(m[2] || m[4] ? ['|'] : [])].join(' ');
  }).join(' ');
}

/** "yüz elli" → "150", "iki buçuk" → "2.5", "on iki" → "12" */
function numberWords(str) {
  const tk = str.split(/\s+/), out = [];
  let i = 0;
  while (i < tk.length) {
    if (!isNumWord(tk[i]) || tk[i] === 'buçuk') { out.push(tk[i++]); continue; }
    let total = 0, cur = 0, frac = 0, last = '', j = i;
    while (j < tk.length && isNumWord(tk[j])) {
      const w = tk[j];
      if (w in ONES) { if (last === 'one') break; cur += ONES[w]; last = 'one'; }
      else if (w in TENS) { if (last === 'one' || last === 'ten') break; cur += TENS[w]; last = 'ten'; }
      else if (w === 'yüz') { cur = (cur || 1) * 100; last = 'hund'; }
      else if (w === 'bin') { total += (cur || 1) * 1000; cur = 0; last = 'thou'; }
      else { frac = 0.5; last = 'frac'; j++; break; } // yarım / buçuk
      j++;
    }
    if (j === i) j = i + 1; // ilerleme garantisi
    out.push(String(total + cur + frac));
    i = j;
    if (tk[i] === 'buçuk' && frac === 0) { out[out.length - 1] = String(Number(out[out.length - 1]) + 0.5); i++; }
  }
  return out.join(' ');
}

export function normalize(text) {
  let s = String(text || '').toLocaleLowerCase('tr').replace(/[’‘`´]/g, "'");
  s = s.replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2');                       // 1.000 → 1000
  s = s.replace(/(\d)\s*'\s*[a-zçğıöşü]+/g, '$1');                      // 40'a, 100'lük
  s = s.replace(/(\d)(?:lik|lık|luk|lük|ya|ye|a|e)(?![a-zçğıöşü])/g, '$1'); // 100lük
  s = s.replace(/buçu[kğ][a-zçğıöşü]*/g, 'buçuk');                       // buçukluk, buçuğa
  s = s.replace(/(\d+)(?<![.,]\d+)\s*buçuk/g, '$1.5');                 // 2 buçuk, 6 buçuk metre
  s = numberWords(splitNumberWords(s)).replace(/\s*\|/g, '');
  s = s.replace(/(\d)\s*[x×*]\s*(?=\d)/g, '$1 ');                      // 40x40x3
  s = s.replace(/(\d)\s+(?:a|e|ya|ye|x|ile|çarpı)\s+(?=\d)/g, '$1 ');    // 40 a 40
  return s.replace(/\s+/g, ' ').trim();
}

const QTY_RE = /(\d+(?:[.,]\d+)?)\s*(?:adet|tane|parça|pcs|pc|pieces?)(?![a-zçğıöşü])/;

export function detectProfile(s) {
  let m;
  if ((m = s.match(/(?<![a-zçğıöşü])(ipe|hea|heb|npu|upn)(?![a-zçğıöşü])/))) return m[1] === 'upn' ? 'npu' : m[1];
  if (/delikli|perforated/.test(s)) return 'perf';
  if (/hasır|hasir|mesh|tel örgü|(?<![a-zçğıöşü])file(?![a-zçğıöşü])/.test(s)) return 'mesh';
  if (/(?<![a-zçğıöşü])(sac|plaka|levha|sheet|plate)(?![a-zçğıöşü])/.test(s)) return 'sheet';
  if (/kutu|(?<![a-zçğıöşü])box(?![a-zçğıöşü])/.test(s)) return 'box';
  if (/boru|(?<![a-zçğıöşü])(pipe|tube)(?![a-zçğıöşü])/.test(s)) return 'rtube';
  if (/altıgen|hex/.test(s)) return 'hex';
  if (/köşebent|köşe demir|angle|(?<![a-zçğıöşü])l profil/.test(s)) return 'angle';
  if (/(?<![a-zçğıöşü])u profil|channel/.test(s)) return 'channel';
  if (/(?<![a-zçğıöşü])t profil|(?<![a-zçğıöşü])tee(?![a-zçğıöşü])/.test(s)) return 'tee';
  if (/(?<![a-zçğıöşü])(lama|flat)(?![a-zçğıöşü])/.test(s)) return 'flat';
  if (/yuvarlak|(?<![a-zçğıöşü])(mil|round|rod)(?![a-zçğıöşü])/.test(s)) return 'round';
  if (/kare|square/.test(s)) return /profil/.test(s) ? 'box' : 'square';
  if (/dikdörtgen|rect/.test(s)) return /profil/.test(s) ? 'box' : 'rect';
  if (/profil/.test(s)) return 'box';
  return undefined;
}

export function detectMaterial(s) {
  if (/paslanmaz|inox|krom|stainless/.test(s)) return { id: /316/.test(s) ? 'ss316' : 'ss304', strip: /\b(316|304)\b/, explicit: true };
  const T = [['alu', /alüminyum|aluminyum|alüminium|aluminium|aluminum|(?<![a-z])alu(?![a-z])/], ['copper', /bakır|copper/], ['brass', /pirinç|brass/],
    ['bronze', /bronz/], ['cast', /döküm|dökme|cast iron/], ['ti', /titanyum|titanium/], ['galv', /galvaniz|galv/], ['steel', /çelik|demir|st ?37|s235|steel/]];
  for (const [id, re] of T) if (re.test(s)) return { id, explicit: true };
  return { id: 'steel', explicit: false };
}

const MM = { mm: 1, cm: 10, m: 1000 };
const unitOf = u => (!u ? null : /^(mili|milli|mm)/.test(u) ? 'mm' : /^(santi|centi|cm)/.test(u) ? 'cm' : 'm');
const NUM_RE = /(\d+(?:[.,]\d+)?)\s*(millimet(?:er|re)s?|milimetre|milim|mm|centimet(?:er|re)s?|santimetre|santim|cm|metres?|meters?|mt|m)?(?![a-zçğıöşü0-9])/g;
const num = v => Number(String(v).replace(',', '.'));

/** Eksik/geçersiz zorunlu alanlar (UI canlı düzeltmede de kullanır). */
export function missingOf(it) {
  const p = getProfile(it.profile);
  if (!p) return ['profile'];
  const m = [];
  if (p.kind === 'std') { if (!STD[p.std].sizes[it.dims?.size]) m.push('size'); }
  else p.fields.forEach(f => { if (!f.pct && !(it.dims?.[f.k] > 0)) m.push(f.k); });
  if ((p.kind === 'lin' || p.kind === 'std') && !(it.lenMm > 0)) m.push('len');
  if (!(it.qty >= 1)) m.push('qty');
  return m;
}

function parseSegment(seg) {
  let s = seg.trim();
  if (!s) return null;
  const mat = detectMaterial(s);
  if (mat.strip) s = s.replace(mat.strip, ' ');
  const profile = detectProfile(s);

  let qty, qm = s.match(QTY_RE);
  if (qm) { qty = Math.max(1, Math.round(num(qm[1]))); s = s.replace(QTY_RE, ' '); }

  // Sayılar ve etiketleri
  const nums = [];
  let m;
  NUM_RE.lastIndex = 0;
  while ((m = NUM_RE.exec(s))) {
    const before = s.slice(Math.max(0, m.index - 22), m.index), after = s.slice(NUM_RE.lastIndex, NUM_RE.lastIndex + 18);
    let tag = null;
    if (/^\s*%/.test(after) || /(?:yüzde|%)\s*$/.test(before)) tag = 'pct';
    else if (/(?:boy|boyu|uzunluk|length)\s*$/.test(before)) tag = 'len';
    else if (/^\s*(?:boy|uzunluk|boyunda|long)/.test(after)) tag = 'len?'; // "3000 boy" (zayıf; "boy 3000" varsa geçersiz)
    else if (/^\s*(?:kal[ıi]nl[ıi]k|cidar|et(?![a-zçğıöşü])|thick)/.test(after) || /(?:kal[ıi]nl[ıi][kğ]\w*|cidar|(?<![a-zçğıöşü])et|thick\w*)\s*$/.test(before)) tag = 't';
    else if (/^\s*(?:çap|dia)/.test(after) || /(?:çap\w*|dia\w*)\s*$/.test(before)) tag = 'd';
    nums.push({ v: num(m[1]), unit: unitOf(m[2]), tag });
  }
  if (!profile && !nums.length) return null;
  const hasStrongLen = nums.some(n => n.tag === 'len');
  nums.forEach(n => { if (n.tag === 'len?') n.tag = hasStrongLen ? null : 'len'; });

  const p = getProfile(profile);
  const toMm = n => n.v * MM[n.unit || 'mm'];
  const take = i => nums.splice(i, 1)[0];
  const dims = {};
  let lenMm;
  const defaults = [];

  // Boy
  if (!p || p.kind === 'lin' || p.kind === 'std') {
    let i = nums.findIndex(n => n.tag === 'len');
    if (i < 0) i = nums.findIndex(n => n.unit === 'm');
    if (i >= 0) { const n = take(i); lenMm = n.unit ? n.v * MM[n.unit] : (n.v <= 30 ? n.v * 1000 : n.v); }
  }
  // Açıklık oranı
  const pi = nums.findIndex(n => n.tag === 'pct');
  if (pi >= 0) { const n = take(pi); if (p?.id === 'perf') dims.open = n.v; }

  let size;
  if (p?.kind === 'std') {
    if (nums.length) size = nums.shift().v;
  } else if (p) {
    const fields = p.fields.filter(f => !f.pct).map(f => f.k);
    const free = k => fields.includes(k) && dims[k] === undefined;
    for (const k of ['t', 'd']) { const i = nums.findIndex(n => n.tag === k); if (i >= 0 && free(k)) dims[k] = toMm(take(i)); }
    if (free('t') && nums.length >= 2) {
      let best = -1;
      nums.forEach((n, i) => { if (n.unit === 'mm' && n.v <= 100 && (best < 0 || n.v < nums[best].v)) best = i; });
      if (best >= 0) dims.t = toMm(take(best));
    }
    for (const k of fields) if (dims[k] === undefined && nums.length) dims[k] = toMm(nums.shift());
    if (p.id === 'perf' && dims.open === undefined) { dims.open = 40; defaults.push('open'); }
  }
  const extra = nums.length;

  const item = { profile, mat: mat.id, matExplicit: mat.explicit, dims, lenMm, qty: qty ?? 1, qtyDefault: qty == null, extra, defaults, raw: seg.trim() };
  let snapped = false;
  if (p?.kind === 'std' && size != null) {
    const keys = Object.keys(STD[p.std].sizes).map(Number);
    const exact = keys.includes(size);
    dims.size = exact ? size : keys.reduce((a, b) => (Math.abs(b - size) < Math.abs(a - size) ? b : a));
    snapped = !exact;
  }
  item.snapped = snapped;
  item.missing = missingOf(item);
  item.confidence = Math.max(0, Math.min(1, 1 - 0.3 * item.missing.length - 0.1 * extra - (snapped ? 0.2 : 0) - (item.qtyDefault ? 0.05 : 0)));
  return item;
}

function splitItems(norm) {
  const parts = norm.split(/(?:^|\s)(?:ve|sonra|ardından|ayrıca|bir de|ek olarak|and|then)(?=\s|$)/).map(x => x.trim()).filter(Boolean);
  const segs = [];
  for (const part of parts) for (const q of part.split(/(?<=\d\s*(?:adet|tane|parça|pcs|pc|pieces?))\s+/)) if (q.trim()) segs.push(q.trim());
  // Sayı/profil içermeyen parça (yalnız adet, "paslanmaz" gibi sıfat) komşu kaleme bağlanır:
  // adet içerenler sonraki kaleme, diğerleri önceki kaleme.
  const out = [];
  let carry = '';
  segs.forEach((sg, i) => {
    const strip = sg.replace(QTY_RE, '');
    const empty = !/\d/.test(strip) && !detectProfile(strip);
    if (!empty) { out.push((carry + ' ' + sg).trim()); carry = ''; }
    else if (QTY_RE.test(sg) && i < segs.length - 1) carry = (carry + ' ' + sg).trim();
    else if (out.length) out[out.length - 1] += ' ' + sg;
    else carry = (carry + ' ' + sg).trim();
  });
  return out;
}

/** parseVoice(text) → { items:[{profile,mat,dims,lenMm,qty,confidence,missing,...}], norm } */
export function parseVoice(text) {
  const norm = normalize(text);
  const items = splitItems(norm).map(parseSegment).filter(Boolean);
  return { items, norm };
}
