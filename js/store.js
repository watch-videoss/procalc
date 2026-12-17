// localStorage sarmalayıcı. Anahtarlar tek yerde; ileride IndexedDB'ye geçmek kolay.
const P = 'procalc.';
export const load = (k, def) => {
  try { const v = localStorage.getItem(P + k); return v == null ? def : JSON.parse(v); } catch { return def; }
};
export const save = (k, v) => { try { localStorage.setItem(P + k, JSON.stringify(v)); } catch { /* dolu/engelli */ } };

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
  for (const [k, v] of Object.entries(j.data)) save(k, v);
}
