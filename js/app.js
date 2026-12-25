import { MATERIALS, PROFILES, STD, STD_DEFAULT, CURRENCIES, DEFAULT_RATES, RATES_DATE, OLD_PLACEHOLDER_RATES } from './data.js';
import { compute, parseNum, numStr, fmt, getProfile, getMaterial, UNITS } from './calc.js';
import { t, tx, setLang, getLang } from './i18n.js';
import { load, save, addHistory, getHistory, delHistory, clearHistory, exportAll, importAll } from './store.js';
import { preview } from './preview.js';
import { FLAGS } from './features.js';
import { initVoice, openVoice } from './voice-ui.js';
import { renderCut } from './cutting-ui.js';
import { fetchRates } from './rates.js';
import { APP_VERSION } from './version.js';
import { validateCalc } from './guard.js';
import { readLog, clearLog, formatReport, record } from './blackbox.js';
import { renderQuote, addQuoteItem, addQuoteFire } from './quote-ui.js';
import { homeView, catView, stripView, shapeHeader, pushRecent, toggleFav, validFavs, validRecents } from './home.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Durum ----------
const defSettings = { lang: 'tr', theme: 'auto', outCur: 'TRY', rates: { ...DEFAULT_RATES }, densities: {}, company: { name: '', phone: '', logo: '' } };
const S = { ...defSettings, ...load('settings', {}) };
S.rates = { ...DEFAULT_RATES, ...S.rates };
// Eski yer tutucu kurlar (40/46) kayıtlıysa ve kullanıcı değiştirmediyse güncel varsayılana geçir
if (!S.ratesDate && S.rates.USD === OLD_PLACEHOLDER_RATES.USD && S.rates.EUR === OLD_PLACEHOLDER_RATES.EUR) { S.rates = { ...DEFAULT_RATES }; }
S.company = { ...defSettings.company, ...S.company };
// Bozuk/sıfır/boş kur (içe aktarma, elle düzenleme) hesabı sessizce bozmasın: varsayılana dön ve kara kutuya yaz
for (const c of ['USD', 'EUR']) if (!(Number(S.rates[c]) > 0)) { record('guard', `kur geçersizdi (${c}=${S.rates[c]}), varsayılana döndü`); S.rates[c] = DEFAULT_RATES[c]; }
const fmtDate = iso => { const [y, m, d] = String(iso).split('-'); return `${d}.${m}.${y}`; };
const persistSettings = () => save('settings', S);

const defDims = pid => {
  const p = getProfile(pid), o = {};
  if (p.kind === 'std') o.size = STD_DEFAULT[p.std];
  else p.fields.forEach(f => { o[f.k] = String(f.def); });
  return o;
};
const defForm = () => ({ profile: 'box', mat: 'steel', dimUnit: 'mm', lenUnit: 'm', len: '6', qty: '1', dims: defDims('box'), price: '', basis: 'kg', cur: 'TRY' });
let F = { ...defForm(), ...load('form', {}) };
if (!getProfile(F.profile)) F = defForm();
const persistForm = () => save('form', F);

let tab = 'calc';
// Hesap sekmesinin alt ekranı: 'home' (kategori kartları) | 'cat' (şekil listesi) | 'calc' (hesap)
let screen = 'home', catId = 'profiles';
let favs = validFavs(load('favs', [])), recents = validRecents(load('recent', [])), memo = load('memo', {});
let lastText = '';

// ---------- Hesap girişi ----------
/** Metre biriminde ve %'de nokta ondalıktır (6.125 m); mm/cm'de 1.250 = 1250. */
const dimNum = (v, unit, pct) => parseNum(v, !!pct || unit === 'm');
const getF = () => F;
function buildInput(form) {
  const F = form || getF();
  const p = getProfile(F.profile), uf = UNITS[F.dimUnit];
  const dims = {};
  if (p.kind === 'std') dims.size = Number(F.dims.size);
  else p.fields.forEach(f => { const v = dimNum(F.dims[f.k], F.dimUnit, f.pct); dims[f.k] = f.pct ? v : v * uf; });
  const dRaw = parseNum(S.densities[F.mat], true);
  return {
    profile: F.profile, material: F.mat, density: dRaw > 0 ? dRaw : undefined, dims,
    lenMm: dimNum(F.len, F.lenUnit) * UNITS[F.lenUnit], qty: parseNum(F.qty),
    price: { value: F.price, basis: F.basis, cur: F.cur }, outCur: S.outCur, rates: S.rates,
  };
}
/** Doğrulama bulgusunu kullanıcı diliyle yazar. pid: profil (alan adı için). */
const fieldLabel = (pid, f) => { const fd = getProfile(pid)?.fields?.find(x => x.k === f); return fd ? tx(fd) : ({ len: t('length'), qty: t('qty'), price: t('price'), size: t('size') }[f] || f); };
const issueMsg = (i, pid) => t(i.code).replace('{f}', fieldLabel(pid, i.f)).replace('{x}', i.x ?? '');
/** Hatalı alanları kırmızı çerçeveyle işaretler (voice kartındaki .miss ile aynı stil). */
function markFields(iss) {
  document.querySelectorAll('#view .fld.miss').forEach(e => e.classList.remove('miss'));
  for (const i of iss) if (i.lvl === 'err') (document.querySelector(`#view [data-d="${i.f}"],#view [data-k="${i.f}"]`)?.closest('.fld'))?.classList.add('miss');
}
const basisFor = p => (p.kind === 'plate' || p.kind === 'mesh' ? ['kg', 'm2', 'pc'] : ['kg', 'm', 'pc']);

// ---------- Görünümler ----------
const opts = (list, sel) => list.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(sel) ? ' selected' : ''}>${esc(l)}</option>`).join('');

function calcView() {
  const p = getProfile(F.profile);
  if (!basisFor(p).includes(F.basis)) F.basis = 'kg';
  let fields = '';
  if (p.kind === 'std') {
    fields = `<label class="fld"><span>${t('size')} (${p.tr})</span><select data-d="size">${opts(Object.keys(STD[p.std].sizes).map(k => [k, `${p.tr} ${k}`]), F.dims.size)}</select></label>`;
  } else {
    fields = p.fields.map(f => `<label class="fld"><span>${esc(tx(f))} ${f.pct ? '' : `<small>${F.dimUnit}</small>`}</span><input data-d="${f.k}" inputmode="decimal" autocomplete="off" value="${esc(F.dims[f.k] ?? '')}"></label>`).join('');
  }
  const hasLen = p.kind === 'lin' || p.kind === 'std';
  const lenField = hasLen ? `<label class="fld"><span>${t('length')} <small>${F.lenUnit}</small></span><input data-k="len" inputmode="decimal" autocomplete="off" value="${esc(F.len)}"></label>` : '';
  return `
  ${stripView(F.profile)}
  <section class="card">
    ${shapeHeader(F.profile, favs.includes(F.profile))}
    <label class="fld"><span>${t('material')}</span><select data-k="mat">${opts(MATERIALS.map(m => [m.id, `${tx(m)} · ${fmt(parseNum(S.densities[m.id], true) > 0 ? parseNum(S.densities[m.id], true) : m.d, 3, getLang())}`]), F.mat)}</select></label>
    <div class="grid">${fields}${lenField}
      <label class="fld"><span>${t('qty')}</span><input data-k="qty" inputmode="numeric" autocomplete="off" value="${esc(F.qty)}"></label>
    </div>
    <div class="row2">
      ${p.kind === 'std' ? '' : `<label class="fld"><span>${t('dim_unit')}</span><select data-k="dimUnit">${opts(Object.keys(UNITS).map(u => [u, u]), F.dimUnit)}</select></label>`}
      ${hasLen ? `<label class="fld"><span>${t('len_unit')}</span><select data-k="lenUnit">${opts(Object.keys(UNITS).map(u => [u, u]), F.lenUnit)}</select></label>` : ''}
    </div>
    <div class="row3">
      <label class="fld"><span>${t('price')}</span><input data-k="price" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(F.price)}"></label>
      <label class="fld"><span>${t('basis')}</span><select data-k="basis">${opts(basisFor(p).map(b => [b, t('basis_' + b)]), F.basis)}</select></label>
      <label class="fld"><span>${t('currency')}</span><select data-k="cur">${opts(CURRENCIES.map(c => [c, c]), F.cur)}</select></label>
    </div>
  </section>
  <section id="res" class="card res"></section>`;
}

function updateResults() {
  const el = $('#res');
  if (!el) return;
  const p = getProfile(F.profile), m = getMaterial(F.mat), lang = getLang();
  const r = compute(buildInput());
  const prev = `<div class="prev">${preview(F.profile, p.kind === 'std' ? { size: Number(F.dims.size) } : Object.fromEntries(p.fields.map(f => [f.k, dimNum(F.dims[f.k], F.dimUnit, f.pct)])))}</div>`;
  const iss = validateCalc(buildInput()), errs = iss.filter(i => i.lvl === 'err');
  markFields(iss);
  if (errs.length) {   // imkansız/negatif/sıfır giriş: güvenilmez sonucu gösterme
    lastRes = null; lastText = '';
    el.innerHTML = `<div class="resrow">${prev}<div class="warn bad" role="alert"><b>${t('g_err_title')}</b><ul>${errs.map(i => `<li>${esc(issueMsg(i, F.profile))}</li>`).join('')}</ul></div></div>`;
    return;
  }
  if (!r.ok) { el.innerHTML = `<div class="resrow">${prev}<p class="hint">${t('enter_values')}</p></div>`; lastText = ''; return; }
  const total = r.totalKg >= 1000 ? `${fmt(r.totalKg / 1000, 3, lang)} <small>${t('ton')}</small>` : `${fmt(r.totalKg, 2, lang)} <small>kg</small>`;
  const stat = (k, v) => `<div class="stat"><span>${t(k)}</span><b>${v}</b></div>`;
  let h = `<div class="resrow">${prev}<div class="big"><span>${t('total_weight')}</span><b>${total}</b>${r.totalKg >= 1000 ? `<em>${fmt(r.totalKg, 1, lang)} kg</em>` : ''}</div></div><div class="stats">`;
  h += stat('unit_weight', `${fmt(r.unitKg, 3, lang)} kg`);
  if (r.kgPerM != null) h += stat('kg_per_m', fmt(r.kgPerM, 3, lang));
  if (r.areaM2 != null) h += stat('area', `${fmt(r.areaM2, 3, lang)} m²`);
  else h += stat('total_len', `${fmt(r.totalLenM, 2, lang)} m`);
  if (r.cost) {
    h += stat('unit_cost', `${fmt(r.cost.unit, 2, lang)} ${r.cost.cur}`);
    h += `<div class="stat wide"><span>${t('total_cost')}</span><b>${fmt(r.cost.total, 2, lang)} ${r.cost.cur}</b></div>`;
  }
  h += '</div>' + r.warns.map(w => `<div class="warn">⚠ ${t(w)}</div>`).join('') + iss.filter(i => i.lvl === 'warn').map(i => `<div class="warn">⚠ ${esc(issueMsg(i, F.profile))}</div>`).join('');
  h += `<div class="btns"><button class="btn pri" data-act="save">${t('save')}</button><button class="btn" data-act="copy">${t('copy')}</button>${FLAGS.quotes ? `<button class="btn" data-act="toquote">🧾 ${t('q_add')}</button>` : ''}</div>`;
  el.innerHTML = h;
  const dimTxt = p.kind === 'std' ? `${p.tr} ${F.dims.size}` : p.fields.map(f => F.dims[f.k]).join('×') + (p.fields.some(f => f.pct) ? '' : ' ' + F.dimUnit);
  lastText = `${t('summary_title')}\n${tx(p)} ${dimTxt}${p.kind === 'lin' || p.kind === 'std' ? ` × ${F.len} ${F.lenUnit}` : ''}\n${tx(m)} · ${F.qty} ${t('pc')}\n${t('total_weight')}: ${fmt(r.totalKg, 2, lang)} kg` + (r.cost ? `\n${t('total_cost')}: ${fmt(r.cost.total, 2, lang)} ${r.cost.cur}` : '');
  lastRes = r;
}
let lastRes = null;

function histView() {
  const h = getHistory();
  if (!h.length) return `<p class="hint pad">${t('hist_empty')}</p>`;
  return `<ul class="hist">${h.map(e => `<li><button class="hbtn" data-act="open" data-id="${e.id}"><b>${esc(e.label)}</b><span>${esc(e.sub)}</span><i>${new Date(e.ts).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })}</i></button><button class="x" data-act="del" data-id="${e.id}" aria-label="${t('del')}">✕</button></li>`).join('')}</ul>
  <div class="btns"><button class="btn danger" data-act="clear">${t('clear_all')}</button></div>`;
}

function setView() {
  return `<section class="card">
    <div class="row2">
      <label class="fld"><span>${t('language')}</span><select data-s="lang">${opts([['tr', 'Türkçe'], ['en', 'English']], S.lang)}</select></label>
      <label class="fld"><span>${t('theme')}</span><select data-s="theme">${opts([['auto', t('theme_auto')], ['dark', t('theme_dark')], ['light', t('theme_light')]], S.theme)}</select></label>
    </div>
    <label class="fld"><span>${t('out_cur')}</span><select data-s="outCur">${opts(CURRENCIES.map(c => [c, c]), S.outCur)}</select></label>
  </section>
  <section class="card"><h3>${t('co_title')}</h3>
    <div class="row2"><label class="fld"><span>${t('co_name')}</span><input data-co="name" value="${esc(S.company.name)}" autocomplete="off"></label>
    <label class="fld"><span>${t('co_phone')}</span><input data-co="phone" inputmode="tel" value="${esc(S.company.phone)}" autocomplete="off"></label></div>
    <div class="btns">${S.company.logo ? `<img class="logoprev" src="${esc(S.company.logo)}" alt=""><button class="btn danger" data-act="rmlogo">${t('co_logo_rm')}</button>` : `<label class="btn" for="logo">${t('co_logo')}</label>`}<input id="logo" type="file" accept="image/*" hidden></div>
  </section>
  <section class="card"><h3>${t('rates')}</h3><p class="hint">${t('rate_note')}</p>
    <div class="row2">${['USD', 'EUR'].map(c => `<label class="fld"><span>${c} → TRY</span><input data-r="${c}" inputmode="decimal" value="${esc(S.rates[c])}"></label>`).join('')}</div>
    <p class="hint" id="ratemeta">${t('rate_last')}: ${esc(fmtDate(S.ratesDate || RATES_DATE))} · ${t(S.ratesSrc === 'net' ? 'rate_src_net' : S.ratesSrc === 'manual' ? 'rate_src_manual' : 'rate_src_def')}</p>
    <div class="btns"><button class="btn" data-act="fetchrates">🌐 ${t('rate_fetch')}</button></div>
    <p class="hint" id="ratemsg" aria-live="polite"></p>
  </section>
  <section class="card"><h3>${t('densities')}</h3><p class="hint">${t('density_note')}</p>
    <div class="grid">${MATERIALS.map(m => `<label class="fld"><span>${esc(tx(m))}</span><input data-den="${m.id}" inputmode="decimal" placeholder="${m.d}" value="${esc(S.densities[m.id] ?? '')}"></label>`).join('')}</div>
  </section>
  <section class="card"><h3>${t('diag_title')}</h3><p class="hint">${t('diag_note')}</p>
    <p class="hint" id="diagmeta">${t('diag_count')}: ${readLog().length}</p>
    <div class="btns"><button class="btn" data-act="diagcopy">📋 ${t('diag_copy')}</button><button class="btn" data-act="diagclear">${t('diag_clear')}</button></div></section>
  <section class="card"><div class="btns">
    <button class="btn" data-act="export">${t('export')}</button>
    <label class="btn" for="imp">${t('import')}</label><input id="imp" type="file" accept="application/json" hidden>
    <button class="btn" data-act="resetdens">${t('reset')}</button></div>
    <p class="hint">${t('coming')}<br>${t('pro_note')}</p>
    <p class="hint ver">ProCalc v${APP_VERSION}</p></section>`;
}

// ---------- Kabuk ----------
function applyTheme() {
  document.documentElement.dataset.theme = S.theme;
}
/** Yapışkan şerit başlığın hemen altına otursun (iPhone çentik payı dahil). */
const setTopH = () => { const h = document.querySelector('.top'); if (h) document.documentElement.style.setProperty('--topH', (h.getBoundingClientRect().height - 1) + 'px'); };
window.addEventListener('resize', setTopH);
const recentLabel = e => { const { p, dimTxt } = labelOf(e); return `${dimTxt} · ${tx(getMaterial(e.mat))}`; };
/** Hesap ekranından ayrılırken geçerli sonucu "son kullanılanlar"a yazar. */
function commitRecent() {
  if (screen !== 'calc') return;
  try { if (!compute(buildInput()).ok) return; } catch { return; }
  recents = pushRecent(recents, F); save('recent', recents);
}
/** Şekil değiştirir: malzeme, birim fiyat, para birimi, adet, boy korunur; ölçüler profile göre hatırlanır. */
function selectProfile(id) {
  if (!getProfile(id)) return;
  if (id !== F.profile) { memo[F.profile] = F.dims; F.profile = id; F.dims = memo[id] || defDims(id); save('memo', memo); }
  if (!basisFor(getProfile(id)).includes(F.basis)) F.basis = 'kg';
  persistForm(); screen = 'calc'; render(); window.scrollTo(0, 0);
}
function render() {
  setLang(S.lang); applyTheme();
  document.title = 'ProCalc — ' + t('tagline'); $('#tagline').textContent = t('tagline'); $('#fab').setAttribute('aria-label', t('voice_title'));
  document.documentElement.setAttribute('data-screen', tab + (tab === 'calc' ? '/' + screen : ''));   // kara kutu için
  $('#nav').innerHTML = [['calc', '⚖', 'tab_calc'], FLAGS.cutting && ['cut', '✂', 'tab_cut'], FLAGS.quotes && ['quote', '🧾', 'tab_quote'], ['hist', '🕘', 'tab_hist'], ['set', '⚙', 'tab_set']].filter(Boolean)
    .map(([id, ic, k]) => `<button class="${tab === id ? 'on' : ''}" data-tab="${id}"><span>${ic}</span>${t(k)}</button>`).join('');
  if (tab === 'cut') renderCut($('#view'), { ctx: () => quoteCtx(), addFire: (cost, cur) => addQuoteFire(cost, cur, quoteCtx()), kgPerM: () => { const r = compute(buildInput()); return r.ok ? r.kgPerM : null; } });
  else if (tab === 'quote') renderQuote($('#view'), quoteCtx);
  else $('#view').innerHTML = tab === 'calc' ? (screen === 'home' ? homeView({ favs, recents, recentLabel }) : screen === 'cat' ? catView(catId, favs) : calcView()) : tab === 'hist' ? histView() : setView();
  const onCalc = tab === 'calc' && screen === 'calc';
  if (onCalc) { updateResults(); const st = $('#strip'), on = st && st.querySelector('.on'); if (on) st.scrollLeft = on.offsetLeft - (st.clientWidth - on.offsetWidth) / 2; }
  $('#fab').hidden = !(FLAGS.voice && tab === 'calc' && screen !== 'home');
  setTopH();
}

// ---------- Sesli giriş entegrasyonu ----------
/** Onaylanan sesli kalemden form oluşturur (fiyat/para birimi mevcut formdan taşınır). */
function formFromItem(it) {
  const p = getProfile(it.profile), f = { ...defForm(), price: F.price, basis: F.basis, cur: F.cur };
  f.profile = it.profile; f.mat = it.mat; f.dimUnit = 'mm'; f.lenUnit = 'm'; f.qty = String(it.qty || '');
  f.dims = defDims(it.profile);
  if (p.kind === 'std') f.dims.size = it.dims.size;
  else p.fields.forEach(fd => { f.dims[fd.k] = it.dims[fd.k] != null ? numStr(+(+it.dims[fd.k]).toFixed(4)) : ''; });
  f.len = it.lenMm > 0 ? numStr(+(it.lenMm / 1000).toFixed(4)) : '';
  if (!basisFor(p).includes(f.basis)) f.basis = 'kg';
  return f;
}
function labelOf(form) {
  const p = getProfile(form.profile);
  const dimTxt = p.kind === 'std' ? `${p.tr} ${form.dims.size}` : p.fields.map(f => form.dims[f.k]).join('×') + (p.fields.some(f => f.pct) ? '' : ' ' + form.dimUnit);
  return { p, dimTxt };
}
const quoteCtx = () => ({ rates: S.rates, outCur: S.outCur, company: S.company });
function itemFromForm(form, r) {
  const { p, dimTxt } = labelOf(form), lin = p.kind === 'lin' || p.kind === 'std';
  return {
    label: `${tx(p)} ${dimTxt}${lin ? ` × ${form.len} ${form.lenUnit}` : ''} · ${tx(getMaterial(form.mat))}`,
    qty: String(r.qty), unitCost: r.cost ? String(+r.cost.unit.toFixed(2)) : '', cur: r.cost ? r.cost.cur : S.outCur, unitKg: r.unitKg,
  };
}
/** Logo'yu 240 px genişliğe küçültüp PNG veri adresine çevirir (localStorage'ı şişirmemek için). */
function readLogo(file) {
  return new Promise(res => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, 240 / img.width), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); res(c.toDataURL('image/png'));
    };
    img.onerror = () => res('');
    img.src = url;
  });
}
initVoice({
  quote: it => { const form = formFromItem(it), r = compute(buildInput(form)); if (r.ok) addQuoteItem(itemFromForm(form, r), quoteCtx()); },
  calc: it => (getProfile(it.profile) ? compute(buildInput(formFromItem(it))) : { ok: false }),
  issues: it => { if (!getProfile(it.profile)) return []; const f = formFromItem(it); return validateCalc(buildInput(f)).filter(i => i.lvl === 'err' && i.code !== 'g_missing').map(i => issueMsg(i, it.profile)); },
  apply: it => { F = formFromItem(it); persistForm(); tab = 'calc'; screen = 'calc'; render(); },
  save: it => {
    const form = formFromItem(it), r = compute(buildInput(form)), { p, dimTxt } = labelOf(form);
    if (!r.ok) return;
    addHistory({ form, label: `🎤 ${tx(p)} ${dimTxt}`, sub: `${tx(getMaterial(form.mat))} · ${form.qty} ${t('pc')} · ${fmt(r.totalKg, 2, getLang())} kg` });
  },
});
$('#fab').addEventListener('click', openVoice);

// ---------- Olaylar ----------
const convertUnit = (from, to, keys) => {
  const r = UNITS[from] / UNITS[to];
  keys.forEach(k => { const v = dimNum(F.dims[k] ?? F.len, from); if (isFinite(v)) F.dims[k] = numStr(+(v * r).toPrecision(8)); });
};

document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.d) { F.dims[el.dataset.d] = el.value; persistForm(); updateResults(); }
  else if (el.dataset.k && el.tagName === 'INPUT') { F[el.dataset.k] = el.value; persistForm(); updateResults(); }
  else if (el.dataset.r) { const v = parseNum(el.value, true); const rm = $('#ratemsg'); if (!(v > 0)) { el.closest('.fld')?.classList.add('miss'); if (rm) rm.textContent = '⚠ ' + t('rate_inline').replace('{x}', S.rates[el.dataset.r]); } else { el.closest('.fld')?.classList.remove('miss'); if (rm) rm.textContent = ''; } if (v > 0) { S.rates[el.dataset.r] = v; S.ratesDate = new Date().toISOString().slice(0, 10); S.ratesSrc = 'manual'; persistSettings(); const m = $('#ratemeta'); if (m) m.textContent = `${t('rate_last')}: ${fmtDate(S.ratesDate)} · ${t('rate_src_manual')}`; } }
  else if (el.dataset.den) { S.densities[el.dataset.den] = el.value; persistSettings(); }
  else if (el.dataset.co) { S.company[el.dataset.co] = el.value; persistSettings(); }
});

document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.r && !(parseNum(el.value, true) > 0)) { el.value = S.rates[el.dataset.r]; el.closest('.fld')?.classList.remove('miss'); }   // geçersiz kalırsa kayıtlı kura dön
  else if (el.dataset.s) { S[el.dataset.s] = el.value; persistSettings(); render(); }
  else if (el.dataset.d) { F.dims[el.dataset.d] = el.value; persistForm(); updateResults(); }
  else if (el.dataset.k && el.tagName === 'SELECT') {
    const k = el.dataset.k, v = el.value;
    if (k === 'profile') { F.profile = v; F.dims = defDims(v); }
    else if (k === 'dimUnit') { const p = getProfile(F.profile); convertUnit(F.dimUnit, v, p.fields.filter(f => !f.pct).map(f => f.k)); F.dimUnit = v; }
    else if (k === 'lenUnit') { const r = UNITS[F.lenUnit] / UNITS[v], n = dimNum(F.len, F.lenUnit); if (isFinite(n)) F.len = numStr(+(n * r).toPrecision(8)); F.lenUnit = v; }
    else F[k] = v;
    persistForm(); render();
  } else if (el.id === 'logo' && el.files[0]) {
    readLogo(el.files[0]).then(d => { if (d) { S.company.logo = d; persistSettings(); render(); } });
  } else if (el.id === 'imp' && el.files[0]) {
    el.files[0].text().then(tx_ => { try { importAll(tx_); location.reload(); } catch { alert('Invalid file'); } });
  }
});

document.addEventListener('click', async e => {
  const nb = e.target.closest('[data-cat],[data-pick],[data-fav],[data-recent]');
  if (nb) {
    const d = nb.dataset;
    if (d.cat) { catId = d.cat; screen = 'cat'; render(); window.scrollTo(0, 0); }
    else if (d.pick) { if (screen === 'calc') commitRecent(); selectProfile(d.pick); }
    else if (d.fav) { favs = toggleFav(favs, d.fav); save('favs', favs); render(); }
    else if (d.recent != null) { const r = recents[+d.recent]; if (r) { F = { ...F, profile: r.profile, mat: r.mat, dimUnit: r.dimUnit, lenUnit: r.lenUnit, len: r.len, qty: r.qty, dims: { ...r.dims } }; if (!basisFor(getProfile(F.profile)).includes(F.basis)) F.basis = 'kg'; persistForm(); screen = 'calc'; render(); window.scrollTo(0, 0); } }
    return;
  }
  const b = e.target.closest('[data-tab],[data-act]');
  if (!b) return;
  if (b.dataset.tab) {
    if (tab === 'calc') commitRecent();
    if (b.dataset.tab === 'calc' && tab === 'calc') screen = 'home';   // Hesap'a tekrar dokunmak ana ekrana döndürür
    tab = b.dataset.tab; render(); return;
  }
  const a = b.dataset.act, id = b.dataset.id;
  if (a === 'home') { commitRecent(); screen = 'home'; render(); window.scrollTo(0, 0); return; }
  if (a === 'voice') { openVoice(); return; }
  if (a === 'diagcopy') {
    const de = document.documentElement, keys = await (window.caches ? caches.keys() : Promise.resolve([])).catch(() => []);
    const text = formatReport(readLog(), { swCache: keys.filter(k => k.startsWith('procalc-')).join(',') || 'yok', lang: de.lang, screen: de.getAttribute('data-screen'), vw: innerWidth, vh: innerHeight, dpr: devicePixelRatio, online: navigator.onLine, standalone: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true, ua: navigator.userAgent });
    try { await navigator.clipboard.writeText(text); b.classList.add('done'); b.textContent = '✓ ' + t('diag_copied'); } catch { prompt('', text); }
    return;
  }
  if (a === 'diagclear') { clearLog(); const m = $('#diagmeta'); if (m) m.textContent = `${t('diag_count')}: 0`; return; }
  if (a === 'toquote' && lastRes) {
    addQuoteItem(itemFromForm(F, lastRes), quoteCtx());
    b.classList.add('done'); b.textContent = '✓ ' + t('q_added'); setTimeout(() => render(), 900);
  } else if (a === 'fetchrates') {
    const msg = $('#ratemsg'); b.disabled = true; msg.textContent = t('rate_fetching');
    try {
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 10000);
      const r = await fetchRates(fetch, ctl.signal); clearTimeout(to);
      S.rates = { ...S.rates, ...r }; S.ratesDate = new Date().toISOString().slice(0, 10); S.ratesSrc = 'net'; persistSettings();
      render(); const m2 = $('#ratemsg'); if (m2) m2.textContent = `✓ ${t('rate_ok')}: USD ${r.USD}, EUR ${r.EUR}`;
    } catch { msg.textContent = t('rate_fail'); b.disabled = false; }
  } else if (a === 'rmlogo') { S.company.logo = ''; persistSettings(); render(); }
  else if (a === 'save' && lastRes) {
    const p = getProfile(F.profile);
    const dimTxt = p.kind === 'std' ? `${p.tr} ${F.dims.size}` : p.fields.map(f => F.dims[f.k]).join('×') + (p.fields.some(f => f.pct) ? '' : ' ' + F.dimUnit);
    addHistory({ form: JSON.parse(JSON.stringify(F)), label: `${tx(p)} ${dimTxt}`, sub: `${tx(getMaterial(F.mat))} · ${F.qty} ${t('pc')} · ${fmt(lastRes.totalKg, 2, getLang())} kg` });
    b.classList.add('done'); b.textContent = '✓ ' + t('saved'); setTimeout(() => render(), 900);
  } else if (a === 'copy' && lastText) {
    try { await navigator.clipboard.writeText(lastText); b.classList.add('done'); b.textContent = '✓ ' + t('copied'); setTimeout(() => render(), 900); } catch { prompt('', lastText); }
  } else if (a === 'open') {
    const e2 = getHistory().find(x => x.id === id);
    if (e2) { F = { ...defForm(), ...e2.form }; persistForm(); tab = 'calc'; screen = 'calc'; render(); }
  } else if (a === 'del') { delHistory(id); render(); }
  else if (a === 'clear') { if (confirm(t('confirm_clear'))) { clearHistory(); render(); } }
  else if (a === 'export') {
    const url = URL.createObjectURL(new Blob([exportAll()], { type: 'application/json' }));
    const l = document.createElement('a'); l.href = url; l.download = 'procalc-yedek.json'; l.click(); URL.revokeObjectURL(url);
  } else if (a === 'resetdens') { S.densities = {}; persistSettings(); render(); }
});

render();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
