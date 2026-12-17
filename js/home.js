// Ana ekran: görsel kategori kartları, kategori ekranı, profil şeridi, favori/son kullanılan.
// Hesap motoruna dokunmaz; yalnız seçim ve görünüm. Saf mantık (pushRecent, toggleFav...) test edilir.
import { PROFILES } from './data.js';
import { preview } from './preview.js';
import { t, tx } from './i18n.js';

export const CATEGORIES = [
  { id: 'profiles', key: 'cat_profiles', ids: ['box', 'angle', 'channel', 'tee', 'ipe', 'hea', 'heb', 'npu'] },
  { id: 'pipebar', key: 'cat_pipebar', ids: ['rtube', 'round', 'square', 'hex'] },
  { id: 'flat', key: 'cat_flat', ids: ['flat', 'rect'] },
  { id: 'sheet', key: 'cat_sheet', ids: ['sheet', 'perf', 'mesh'] },
];
export const ORDER = CATEGORIES.flatMap(c => c.ids);
export const catById = id => CATEGORIES.find(c => c.id === id);
export const catOf = pid => CATEGORIES.find(c => c.ids.includes(pid));

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const prof = id => PROFILES.find(p => p.id === id);

// ---------- Saf mantık ----------
export const recentKey = f => `${f.profile}|${f.mat}|${f.dimUnit}|${JSON.stringify(f.dims)}|${f.len}|${f.qty}`;
/** Son kullanılanlar: yeni kayıt başa, aynı anahtar tekrar etmez, en fazla max. */
export function pushRecent(list, form, max = 6) {
  const e = { key: recentKey(form), profile: form.profile, mat: form.mat, dimUnit: form.dimUnit, lenUnit: form.lenUnit, len: form.len, qty: form.qty, dims: { ...form.dims } };
  return [e, ...list.filter(x => x.key !== e.key)].slice(0, max);
}
export const toggleFav = (list, id) => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]);
export const validFavs = list => list.filter(id => !!prof(id));
export const validRecents = list => list.filter(e => e && prof(e.profile) && e.dims);

// ---------- Görünüm ----------
export const icon = (pid, cls = '') => `<span class="ico ${cls}" aria-hidden="true">${preview(pid, {})}</span>`;

const chip = (pid, on) => `<button class="sc${on ? ' on' : ''}" data-pick="${pid}" aria-label="${esc(tx(prof(pid)))}"${on ? ' aria-current="true"' : ''}>${icon(pid)}<span>${esc(tx(prof(pid)))}</span></button>`;

/** Hesap ekranının üstündeki yatay şekil seçici: geri dönmeden geçiş. */
export function stripView(current) {
  return `<div class="shapestrip" id="strip" role="toolbar" aria-label="${esc(t('pick_shape'))}"><button class="sc home" data-act="home" aria-label="${esc(t('back_home'))}"><span class="ico big">⌂</span><span>${esc(t('home_short'))}</span></button>${ORDER.map(id => chip(id, id === current)).join('')}</div>`;
}

export function shapeHeader(pid, isFav) {
  return `<div class="curshape">${icon(pid, 'lg')}<div><small>${esc(t(catOf(pid).key))}</small><b>${esc(tx(prof(pid)))}</b></div><button class="star${isFav ? ' on' : ''}" data-fav="${pid}" aria-pressed="${isFav}" aria-label="${esc(t(isFav ? 'fav_rm' : 'fav_add'))}">${isFav ? '★' : '☆'}</button></div>`;
}

export function homeView({ favs, recents, recentLabel }) {
  const favRow = favs.length ? `<div class="srow"><h4>★ ${esc(t('home_fav'))}</h4><div class="shapestrip">${favs.map(id => chip(id, false)).join('')}</div></div>` : '';
  const recRow = recents.length ? `<div class="srow"><h4>🕘 ${esc(t('home_recent'))}</h4><div class="shapestrip">${recents.map((e, i) =>
    `<button class="sc rc" data-recent="${i}">${icon(e.profile)}<span class="rn">${esc(tx(prof(e.profile)))}</span><span>${esc(recentLabel(e))}</span></button>`).join('')}</div></div>` : '';
  return `<button class="homevoice" data-act="voice"><span class="mic2">🎤</span><span><b>${esc(t('home_voice'))}</b><small>${esc(t('home_voice_ex'))}</small></span></button>
  ${favRow}${recRow}
  <h3 class="sect">${esc(t('pick_cat'))}</h3>
  <div class="cats">${CATEGORIES.map(c => `<button class="cat" data-cat="${c.id}"><span class="mosaic">${c.ids.slice(0, 4).map(id => icon(id)).join('')}</span><b>${esc(t(c.key))}</b><small>${c.ids.length} ${esc(t('n_shapes'))}</small></button>`).join('')}</div>`;
}

export function catView(catId, favs) {
  const c = catById(catId) || CATEGORIES[0];
  return `<div class="cathead"><button class="btn" data-act="home">← ${esc(t('back_home'))}</button></div>
  <h3 class="sect">${esc(t(c.key))}</h3>
  <div class="tiles">${c.ids.map(id => { const f = favs.includes(id); return `<div class="tile"><button class="tilebtn" data-pick="${id}">${icon(id, 'xl')}<b>${esc(tx(prof(id)))}</b></button><button class="star${f ? ' on' : ''}" data-fav="${id}" aria-pressed="${f}" aria-label="${esc(t(f ? 'fav_rm' : 'fav_add'))}">${f ? '★' : '☆'}</button></div>`; }).join('')}</div>`;
}
