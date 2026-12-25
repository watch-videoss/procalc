// Sesli giriş paneli: mikrofon + metin kutusu + büyük onay kartları (her zaman onay, otomatik onay yok).
import { PROFILES, MATERIALS, STD } from './data.js';
import { parseVoice, missingOf } from './voice-parse.js';
import { getProfile, parseNum, numStr, fmt } from './calc.js';
import { t, tx, getLang } from './i18n.js';

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const EXAMPLES = ["40'a 40'a 3 kutu profil 6 metre 12 adet", "100'lük boru 2 milim 6 metre 4 adet", '20 milim yuvarlak 3 metre 5 adet ve ipe 200 6 metre 2 adet', "1000'e 2000 2 milim paslanmaz sac 4 adet"];

let cb, root, items = [], rec = null, timer = 0;

export function initVoice(callbacks) {
  cb = callbacks;
  root = document.getElementById('vsheet');
  root.addEventListener('click', onClick);
  root.addEventListener('input', onInput);
  root.addEventListener('change', onChange);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !root.hidden) closeVoice(); });
}
export function openVoice() { root.hidden = false; build(); }
export function closeVoice() { stopMic(); root.hidden = true; }

const opts = (list, sel, blank) => (blank ? '<option value="">—</option>' : '') + list.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(sel) ? ' selected' : ''}>${esc(l)}</option>`).join('');

function build() {
  const keep = root.querySelector('#vta')?.value ?? '';
  root.innerHTML = `<div class="panel">
    <div class="vhead"><b>${t('voice_title')}</b><button class="x" data-v="close" aria-label="${t('close')}">✕</button></div>
    <div class="vmic">${SR ? `<button class="mic" data-v="mic" aria-label="mic">🎤</button>` : ''}<span id="vstat" class="hint">${SR ? t('voice_hint') : t('no_speech')}</span></div>
    <textarea id="vta" rows="3" placeholder="${esc(t('transcript_ph'))}" autocomplete="off">${esc(keep)}</textarea>
    <div class="chips">${EXAMPLES.map((e, i) => `<button class="chip" data-v="ex" data-i="${i}">${esc(e)}</button>`).join('')}</div>
    <div id="vcards"></div></div>`;
  if (keep) parseNow(); else renderCards();
}

function setStat(msg) { const el = root.querySelector('#vstat'); if (el) el.textContent = msg; }

// ---------- Mikrofon ----------
function stopMic() { if (rec) { try { rec.stop(); } catch { /* */ } } }
function toggleMic() {
  if (!SR) return;
  if (rec) { stopMic(); return; }
  const ta = root.querySelector('#vta');
  const base = ta.value ? ta.value.trim() + ' ' : '';
  rec = new SR();
  rec.lang = getLang() === 'tr' ? 'tr-TR' : 'en-US';
  rec.continuous = true; rec.interimResults = true;
  rec.onresult = e => {
    let txt = '';
    for (const r of e.results) txt += r[0].transcript + ' ';
    ta.value = (base + txt).trim();
    parseNow();
  };
  rec.onerror = e => setStat(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? t('mic_denied') : e.error === 'no-speech' ? t('no_speech_heard') : e.error === 'aborted' ? t('voice_hint') : t('mic_fail'));   // ham hata kodu gösterme
  rec.onend = () => { rec = null; root.querySelector('.mic')?.classList.remove('on'); if (root.querySelector('#vstat')?.textContent === t('listening')) setStat(t('voice_hint')); };
  try { rec.start(); root.querySelector('.mic')?.classList.add('on'); setStat(t('listening')); } catch { rec = null; setStat(t('mic_fail')); }
}

// ---------- Ayrıştırma ve kartlar ----------
function parseNow() {
  items = parseVoice(root.querySelector('#vta').value).items;
  renderCards();
}

const fieldName = (it, k) => {
  if (k === 'len') return t('length'); if (k === 'qty') return t('qty'); if (k === 'size') return t('size'); if (k === 'profile') return t('profile');
  const f = getProfile(it.profile)?.fields.find(x => x.k === k);
  return f ? tx(f) : k;
};

function titleOf(it) {
  const p = getProfile(it.profile);
  if (!p) return t('profile') + ' ?';
  const dm = p.kind === 'std' ? (it.dims.size ?? '?') : p.fields.filter(f => !f.pct).map(f => (it.dims[f.k] > 0 ? +(+it.dims[f.k]).toFixed(2) : '?')).join('×') + ' mm';
  return `${tx(p)} ${dm}`;
}

const probs = it => (cb.issues ? cb.issues(it) : []);
function topHtml(it) {
  const r = cb.calc(it), p = getProfile(it.profile), lang = getLang();
  const miss = missingOf(it);
  const sub = [p && (p.kind === 'lin' || p.kind === 'std') ? `${it.lenMm > 0 ? fmt(it.lenMm / 1000, 3, lang) : '?'} m` : null, `${it.qty || '?'} ${t('pc')}`, tx(MATERIALS.find(m => m.id === it.mat))].filter(Boolean).join(' · ');
  const w = r.ok && !probs(it).length ? (r.totalKg >= 1000 ? `${fmt(r.totalKg / 1000, 3, lang)} ${t('ton')}` : `${fmt(r.totalKg, 2, lang)} kg`) : '—';
  const st = miss.length || probs(it).length ? `<span class="vst bad">⚠ ${t('missing')}</span>` : `<span class="vst ok">✓ ${t('ready')}</span>`;
  return `${st}<div class="vt1">${esc(titleOf(it))}</div><div class="vt2">${esc(sub)}</div>
    <div class="vw"><span>${t('total_weight')}</span><b>${w}</b>${r.ok && r.cost ? `<em>${fmt(r.cost.total, 2, lang)} ${r.cost.cur}</em>` : ''}</div>
    ${miss.length ? `<div class="warn">⚠ ${t('missing')}: ${miss.map(k => fieldName(it, k)).join(', ')}</div>` : (it.qtyDefault ? `<div class="hint">${t('qty_default')}</div>` : '')}
    ${probs(it).map(m => `<div class="warn bad" role="alert">⚠ ${esc(m)}</div>`).join('')}`;
}
function btnsHtml(it, i) {
  const dis = missingOf(it).length || probs(it).length ? 'disabled' : '';
  return `<button class="btn pri" data-v="apply" data-i="${i}" ${dis}>✓ ${t('to_form')}</button><button class="btn" data-v="save" data-i="${i}" ${dis}>${t('save')}</button>${cb.quote ? `<button class="btn" data-v="quote" data-i="${i}" ${dis}>🧾 ${t('q_add')}</button>` : ''}`;
}

function cardHtml(it, i) {
  const p = getProfile(it.profile), miss = missingOf(it);
  let fields = '';
  if (p?.kind === 'std') {
    fields = `<label class="fld${miss.includes('size') ? ' miss' : ''}"><span>${t('size')}</span><select data-vk="size" data-i="${i}">${opts(Object.keys(STD[p.std].sizes).map(k => [k, `${p.tr} ${k}`]), it.dims.size, true)}</select></label>`;
  } else if (p) {
    fields = p.fields.map(f => `<label class="fld${miss.includes(f.k) ? ' miss' : ''}"><span>${esc(tx(f))} <small>${f.pct ? '%' : 'mm'}</small></span><input data-vk="${f.k}" data-i="${i}" inputmode="decimal" value="${it.dims[f.k] > 0 ? numStr(+(+it.dims[f.k]).toFixed(3)) : ''}"></label>`).join('');
  }
  const hasLen = !p || p.kind === 'lin' || p.kind === 'std';
  return `<section class="card vcard" data-ci="${i}">
    <div class="vtop">${topHtml(it)}</div>
    <div class="row2">
      <label class="fld${miss.includes('profile') ? ' miss' : ''}"><span>${t('profile')}</span><select data-vk="profile" data-i="${i}">${opts(PROFILES.map(x => [x.id, tx(x)]), it.profile, !it.profile)}</select></label>
      <label class="fld"><span>${t('material')}</span><select data-vk="mat" data-i="${i}">${opts(MATERIALS.map(m => [m.id, tx(m)]), it.mat)}</select></label>
    </div>
    <div class="grid">${fields}
      ${hasLen ? `<label class="fld${miss.includes('len') ? ' miss' : ''}"><span>${t('length')} <small>m</small></span><input data-vk="len" data-i="${i}" inputmode="decimal" value="${it.lenMm > 0 ? numStr(+(it.lenMm / 1000).toFixed(4)) : ''}"></label>` : ''}
      <label class="fld${miss.includes('qty') ? ' miss' : ''}"><span>${t('qty')}</span><input data-vk="qty" data-i="${i}" inputmode="numeric" value="${it.qty || ''}"></label>
    </div>
    <div class="btns vbtns">${btnsHtml(it, i)}</div></section>`;
}

function renderCards() {
  const host = root.querySelector('#vcards');
  const hasText = root.querySelector('#vta').value.trim();
  if (!items.length) { host.innerHTML = hasText ? `<p class="hint pad">${t('nothing_parsed')}</p>` : ''; return; }
  const ready = items.filter(it => !missingOf(it).length && !probs(it).length).length;
  host.innerHTML = (items.length > 1 ? `<div class="btns"><button class="btn" data-v="saveall"${ready ? '' : ' disabled'}>${t('save_all')} (${ready}/${items.length})</button></div>` : '') + items.map(cardHtml).join('');
}

function refreshCard(i) {
  const card = root.querySelector(`[data-ci="${i}"]`), it = items[i];
  if (!card) return;
  card.querySelector('.vtop').innerHTML = topHtml(it);
  card.querySelector('.vbtns').innerHTML = btnsHtml(it, i);
  const miss = missingOf(it);
  card.querySelectorAll('input[data-vk],select[data-vk]').forEach(el => el.closest('.fld').classList.toggle('miss', miss.includes(el.dataset.vk)));
}

// ---------- Olaylar ----------
function onInput(e) {
  const el = e.target;
  if (el.id === 'vta') { clearTimeout(timer); timer = setTimeout(parseNow, 350); return; }
  const k = el.dataset.vk;
  if (!k || el.tagName !== 'INPUT') return;
  const it = items[+el.dataset.i], n = parseNum(el.value, k === 'len' || k === 'open');   // boy metre, açıklık %: nokta ondalık
  if (k === 'len') it.lenMm = n > 0 ? n * 1000 : undefined;
  else if (k === 'qty') it.qty = n >= 1 ? Math.floor(n) : 0;
  else it.dims[k] = n > 0 ? n : undefined;
  it.qtyDefault = false;
  refreshCard(+el.dataset.i);
}
function onChange(e) {
  const el = e.target, k = el.dataset.vk;
  if (!k || el.tagName !== 'SELECT') return;
  const i = +el.dataset.i, it = items[i];
  if (k === 'mat') it.mat = el.value;
  else if (k === 'size') it.dims.size = el.value ? Number(el.value) : undefined;
  else if (k === 'profile') {
    it.profile = el.value || undefined;
    const keys = (getProfile(it.profile)?.fields || []).map(f => f.k);
    it.dims = Object.fromEntries(Object.entries(it.dims).filter(([d]) => keys.includes(d)));
    renderCards(); return;
  }
  refreshCard(i);
}
function onClick(e) {
  const b = e.target.closest('[data-v]');
  if (!b) { if (e.target === root) closeVoice(); return; }
  const v = b.dataset.v, i = +b.dataset.i;
  if (v === 'close') closeVoice();
  else if (v === 'mic') toggleMic();
  else if (v === 'ex') { root.querySelector('#vta').value = EXAMPLES[i]; parseNow(); }
  else if (v === 'apply') { closeVoice(); cb.apply(items[i]); }
  else if (v === 'save') { cb.save(items[i]); b.classList.add('done'); b.textContent = '✓ ' + t('saved'); b.disabled = true; }
  else if (v === 'quote') { cb.quote(items[i]); b.classList.add('done'); b.textContent = '✓ ' + t('q_added'); b.disabled = true; }
  else if (v === 'saveall') { items.filter(it => !missingOf(it).length).forEach(cb.save); b.classList.add('done'); b.textContent = '✓ ' + t('saved'); b.disabled = true; }
}
