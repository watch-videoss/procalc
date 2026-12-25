// localStorage sarmalayıcı. Anahtarlar tek yerde; ileride IndexedDB'ye geçmek kolay.
const P = 'procalc.';
export const load = (k, def) => {
  try { const v = localStorage.getItem(P + k); return v == null ? def : JSON.parse(v); } catch { return def; }
};
export const save = (k, v) => { try { localStorage.setItem(P + k, JSON.stringify(v)); } catch { /* dolu/engelli */ } };

// v18 geçişi: v17'ye kadar "1.234" ondalıktı (1,234); artık binlik okunur. Eski kayıtların sonucu değişmesin diye
// yalnız bu biçimdeki sayı metinleri virgüllü yazıma çevrilir. Etiket, not ve müşteri alanlarına dokunulmaz.
const NUM_KEYS = new Set(['a', 'b', 't', 'd', 'h', 'w', 'l', 'p', 'open', 'len', 'qty', 'price', 'unitCost', 'labor', 'shipping', 'fire', 'minRem']);
const MIGRATE = ['form', 'memo', 'recent', 'history', 'quote', 'quotes', 'cut'];
export function migrateNums(x) {
  if (Array.isArray(x)) return x.map(migrateNums);
  if (!x || typeof x !== 'object') return x;
  return Object.fromEntries(Object.entries(x).map(([k, v]) =>
    [k, typeof v === 'string' ? (NUM_KEYS.has(k) && /^\s*[+-]?\d{1,3}\.\d{3}\s*$/.test(v) ? v.replace('.', ',') : v) : migrateNums(v)]));
}
if (load('numv', 1) < 2) {
  for (const k of MIGRATE) { const v = load(k, null); if (v) save(k, migrateNums(v)); }
  save('numv', 2);
}

const MAX_HIST = 200;
export const getHistory = () => load('history', []);
export function addHistory(entry) {
  const h = getHistory();
  h.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), ts: Date.now(), ...entry });
  save('history', h.slice(0, MAX_HIST));
}
export const delHistory = id => save('history', getHistory().filter(x => x.id !== id));
export const clearHistory = () => save('history', []);

export function exportAll() {
  const o = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k.startsWith(P)) o[k.slice(P.length)] = JSON.parse(localStorage.getItem(k));
  }
  return JSON.stringify({ app: 'procalc', v: 1, data: o }, null, 2);
}
export function importAll(text) {
  const j = JSON.parse(text);
  if (j.app !== 'procalc' || typeof j.data !== 'object') throw new Error('bad file');
  const old = !(j.data.numv >= 2);   // v17 ve öncesi yedek
  for (const [k, v] of Object.entries(j.data)) save(k, old && MIGRATE.includes(k) ? migrateNums(v) : v);
  save('numv', 2);
}
