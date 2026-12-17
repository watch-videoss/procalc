// Kesim sekmesi: parça/stok girişi, canlı plan, şerit görselleri, artık havuzu.
import { planCuts, groupBars } from './cutting.js';
import { parseNum, fmt } from './calc.js';
import { t, getLang } from './i18n.js';
import { load, save } from './store.js';
import { CURRENCIES } from './data.js';
import { convertMoney } from './calc.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const defC = () => ({ kerf: '3', kerfLast: true, minRem: '300', kgm: '', price: '', basis: 'kg', pcur: 'TRY', usePool: true, stocks: [{ len: '6000', qty: '' }], parts: [{ len: '', qty: '1' }], poolAdd: { len: '', qty: '1' } });
let C = { ...defC(), ...load('cut', {}) };
let pool = load('pool', []);            // [{len, qty}] mm
let host = null, cb = {}, lastPlan = null, lastText = '', fireInfo = null;
const persist = () => { save('cut', C); save('pool', pool); };
const L = () => getLang();
const hue = id => (parseInt(String(id).replace(/\D/g, ''), 10) || 0) * 47 % 360;

export function renderCut(hostEl, callbacks) {
  host = hostEl; cb = callbacks || {};
  host.innerHTML = formHtml() + '<div id="cres"></div>';
  update();
}

function rows(kind, list, f1, f2, ph2) {
  return list.map((r, i) => `<div class="crow"><input data-ca="${kind}" data-ci="${i}" data-cf="len" inputmode="decimal" placeholder="${f1}" value="${esc(r.len)}">
    <span>×</span><input data-ca="${kind}" data-ci="${i}" data-cf="qty" inputmode="numeric" placeholder="${ph2 || ''}" value="${esc(r.qty)}">
    <button class="x" data-cb="del-${kind}" data-ci="${i}" aria-label="${t('del')}">✕</button></div>`).join('');
}

function formHtml() {
  const poolRows = pool.length
    ? pool.map((r, i) => `<div class="crow"><b class="plen">${fmt(r.len, 0, L())} mm</b><span>×</span><b>${r.qty}</b><button class="x" data-cb="del-pool" data-ci="${i}" aria-label="${t('del')}">✕</button></div>`).join('')
    : `<p class="hint">${t('c_pool_empty')}</p>`;
  return `
  <section class="card"><h3>${t('c_parts')}</h3>
    <div class="chd2"><span>${t('c_len')}</span><span></span><span>${t('c_qty')}</span></div>
    ${rows('parts', C.parts, t('c_len'), '', '1')}
    <div class="crow2"><input data-cs="quick" placeholder="${t('c_quick_ph')}" aria-label="${t('c_quick')}"><button class="btn" data-cb="quick">${t('c_quick_btn')}</button></div>
    <div class="btns"><button class="btn" data-cb="add-parts">${t('c_add')}</button></div></section>
  <section class="card"><h3>${t('c_stocks')}</h3>
    <div class="chd2"><span>${t('c_len')}</span><span></span><span>${t('c_stock_qty')}</span></div>
    ${rows('stocks', C.stocks, t('c_len'), '', '∞')}
    <div class="btns"><button class="btn" data-cb="add-stocks">${t('c_add')}</button></div></section>
  <section class="card"><h3>${t('c_settings')}</h3>
    <div class="row3"><label class="fld"><span>${t('c_kerf')}</span><input data-cs="kerf" inputmode="decimal" value="${esc(C.kerf)}"></label>
    <label class="fld"><span>${t('c_min_rem')}</span><input data-cs="minRem" inputmode="decimal" value="${esc(C.minRem)}"></label>
    <label class="fld"><span>${t('c_kgm')}</span><input data-cs="kgm" inputmode="decimal" value="${esc(C.kgm)}"></label></div>
    <div class="row3" style="margin-top:10px"><label class="fld"><span>${t('c_price')}</span><input data-cs="price" inputmode="decimal" placeholder="0" value="${esc(C.price)}"></label>
    <label class="fld"><span>${t('basis')}</span><select data-cs="basis"><option value="kg"${C.basis === 'kg' ? ' selected' : ''}>${t('basis_kg')}</option><option value="m"${C.basis === 'm' ? ' selected' : ''}>${t('basis_m')}</option></select></label>
    <label class="fld"><span>${t('currency')}</span><select data-cs="pcur">${CURRENCIES.map(x => `<option${x === C.pcur ? ' selected' : ''}>${x}</option>`).join('')}</select></label></div>
    <label class="chk"><input type="checkbox" data-cs="kerfLast" ${C.kerfLast ? 'checked' : ''}> ${t('c_kerf_last')}</label>
    <div class="btns"><button class="btn" data-cb="getkgm">${t('c_kgm_get')}</button></div></section>
  <section class="card"><h3>${t('c_pool')}</h3>
    <label class="chk"><input type="checkbox" data-cs="usePool" ${C.usePool ? 'checked' : ''}> ${t('c_pool_use')}</label>
    ${poolRows}
    <div class="crow2"><input data-cs="plen" inputmode="decimal" placeholder="${t('c_len')}" value="${esc(C.poolAdd.len)}"><input data-cs="pqty" inputmode="numeric" placeholder="${t('c_qty')}" value="${esc(C.poolAdd.qty)}"><button class="btn" data-cb="add-pool">${t('c_pool_add')}</button></div></section>`;
}

// ---------- Plan ----------
function build() {
  const parts = C.parts.map((p, i) => ({ id: 'p' + i, lenMm: parseNum(p.len), qty: p.qty === '' ? 1 : Math.floor(parseNum(p.qty)) })).filter(p => p.lenMm > 0 && p.qty >= 1);
  const stocks = C.stocks.map((s, i) => ({ id: 's' + i, lenMm: parseNum(s.len), qty: s.qty === '' ? Infinity : Math.floor(parseNum(s.qty)), kind: 'new' })).filter(s => s.lenMm > 0 && s.qty >= 1);
  const rem = C.usePool ? pool.map((r, i) => ({ id: 'r' + i, lenMm: r.len, qty: r.qty, kind: 'remnant' })) : [];
  if (!parts.length || !(stocks.length || rem.length)) return null;
  const kerf = parseNum(C.kerf), minRem = parseNum(C.minRem);
  return planCuts({ parts, stocks: [...stocks, ...rem], kerf: kerf >= 0 ? kerf : 3, kerfAfterLast: C.kerfLast, minRemnantMm: minRem >= 0 ? minRem : 300 });
}

function update() {
  const el = host?.querySelector('#cres');
  if (!el) return;
  lastPlan = build();
  if (!lastPlan) { el.innerHTML = `<p class="hint pad">${t('c_empty')}</p>`; lastText = ''; return; }
  const { bars, shortfall, stats } = lastPlan, lang = L(), f = (n, d = 0) => fmt(n, d, lang);
  const kgm = parseNum(C.kgm);
  const need = stats.byStock.map(x => `${x.count} × ${f(x.lenMm)} mm`).join(' + ') || '—';
  const remUsed = stats.remnantsUsed.map(x => `${x.count} × ${f(x.lenMm)} mm`).join(' + ');
  const stat = (k, v, wide) => `<div class="stat${wide ? ' wide' : ''}"><span>${t(k)}</span><b>${v}</b></div>`;
  let h = `<section class="card res"><div class="big"><span>${t('c_need')}</span><b>${esc(need)}</b>${remUsed ? `<em>+ ${t('c_rem')}: ${esc(remUsed)}</em>` : ''}</div><div class="stats">
    ${stat('c_waste', `${f(stats.wastePct, 1)} %`)}${stat('c_net_waste', `${f(stats.netWastePct, 1)} %`)}
    ${stat('c_parts_total', `${f(stats.partsMm / 1000, 2)} m`)}${stat('c_kerf_total', `${f(stats.kerfMm / 1000, 2)} m`)}`;
  if (kgm > 0) h += stat('c_weight_buy', `${f(stats.newStockMm / 1000 * kgm, 1)} kg`) + stat('c_weight_parts', `${f(stats.partsMm / 1000 * kgm, 1)} kg`);
  const price = parseNum(C.price), per = C.basis === 'kg' ? parseNum(C.kgm) : 1, ctx = cb.ctx?.() || { rates: { TRY: 1 }, outCur: 'TRY' };
  fireInfo = null;
  if (price > 0 && per > 0) {
    const toOut = v => convertMoney(v, C.pcur, ctx.outCur, ctx.rates);
    const buy = toOut(stats.newStockMm / 1000 * per * price), fire = toOut(stats.fireMm / 1000 * per * price);
    fireInfo = { fire, cur: ctx.outCur };
    h += `<div class="stat">${'<span>' + t('c_buy_cost') + '</span>'}<b>${f(buy, 2)} ${ctx.outCur}</b></div><div class="stat"><span>${t('c_fire_cost')}</span><b>${f(fire, 2)} ${ctx.outCur}${buy > 0 ? ` <small>(${f(fire / buy * 100, 1)} %)</small>` : ''}</b></div>`;
  } else if (price > 0 && C.basis === 'kg') h += `<div class="hint wide" style="grid-column:1/-1">${t('c_fire_need')}</div>`;
  if (stats.newRemnants.length) h += `<div class="stat wide"><span>${t('c_reusable')}</span><b>${esc(stats.newRemnants.map(x => f(x)).join(' · '))} mm</b></div>`;
  h += '</div>';
  for (const s of shortfall) h += `<div class="warn">⚠ ${f(s.lenMm)} mm × ${s.qty}: ${t(s.reason === 'too_long' ? 'c_too_long' : 'c_no_stock')}</div>`;
  h += `<div class="btns"><button class="btn pri" data-cb="copy">${t('c_copy')}</button>${cb.addFire ? `<button class="btn" data-cb="fire"${fireInfo && fireInfo.fire > 0 ? '' : ' disabled'}>🧾 ${t('c_fire_to_quote')}</button>` : ''}<button class="btn" data-cb="apply"${stats.remnantsUsed.length || stats.newRemnants.length ? '' : ' disabled'}>${t('c_apply')}</button></div></section>`;

  const groups = groupBars(bars), maxLen = Math.max(1, ...bars.map(b => b.lenMm));
  h += `<section class="card"><h3>${t('c_plan')}</h3>` + groups.map(({ bar: b, count }, gi) => `
    <div class="cbar"><div class="chead"><b>${count > 1 ? count + '× ' : ''}${f(b.lenMm)} mm</b> <i class="tag ${b.kind}">${t(b.kind === 'new' ? 'c_new' : 'c_rem')}</i>
      <span>${t('c_waste')}: ${f(b.wasteMm)} mm</span></div>
      <div class="strip" style="width:${(b.lenMm / maxLen * 100).toFixed(1)}%">${b.cuts.map(c => `<span class="seg" style="flex:${c.lenMm};background:hsl(${hue(c.partId)} 55% 40%)">${f(c.lenMm)}</span>`).join('')}${b.wasteMm > 0 ? `<span class="seg waste" style="flex:${b.wasteMm}"></span>` : ''}</div>
      <div class="order">${b.cuts.map(c => f(c.lenMm)).join(' → ')}</div></div>`).join('') + '</section>';
  el.innerHTML = h;

  lastText = `${t('c_plan')} (ProCalc)\n${t('c_kerf')}: ${C.kerf} mm\n${t('c_need')}: ${need}${remUsed ? ` + ${t('c_rem')}: ${remUsed}` : ''}\n${t('c_waste')}: ${f(stats.wastePct, 1)} %\n\n` +
    groups.map(({ bar: b, count }, i) => `${i + 1}) ${count > 1 ? count + '× ' : ''}${f(b.lenMm)} mm (${t(b.kind === 'new' ? 'c_new' : 'c_rem')}): ${b.cuts.map(c => f(c.lenMm)).join(' → ')} | ${t('c_waste')} ${f(b.wasteMm)}`).join('\n') +
    shortfall.map(s => `\n! ${f(s.lenMm)} × ${s.qty}: ${t(s.reason === 'too_long' ? 'c_too_long' : 'c_no_stock')}`).join('');
}

/** Planı işle: kullanılan artıkları havuzdan düş, kurtarılan artıkları ekle. */
function applyPlan() {
  if (!lastPlan) return;
  const add = (len, q) => { const e = pool.find(x => x.len === len); if (e) e.qty += q; else pool.push({ len, qty: q }); };
  for (const u of lastPlan.stats.remnantsUsed) { const e = pool.find(x => x.len === u.lenMm); if (e) e.qty -= u.count; }
  pool = pool.filter(x => x.qty > 0);
  const nr = new Map();
  for (const l of lastPlan.stats.newRemnants) nr.set(l, (nr.get(l) || 0) + 1);
  for (const [l, q] of nr) add(l, q);
  persist(); renderCut(host, cb);
}

// ---------- Olaylar (yalnızca data-ca / data-cs / data-cb) ----------
document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.ca) { C[el.dataset.ca][+el.dataset.ci][el.dataset.cf] = el.value; persist(); update(); }
  else if (el.dataset.cs && el.type !== 'checkbox') {
    const k = el.dataset.cs;
    if (k === 'plen') C.poolAdd.len = el.value; else if (k === 'pqty') C.poolAdd.qty = el.value;
    else if (k !== 'quick') { C[k] = el.value; update(); }
    persist();
  }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.cs && el.type === 'checkbox') { C[el.dataset.cs] = el.checked; persist(); update(); }
});
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-cb]');
  if (!b || !host) return;
  const a = b.dataset.cb, i = +b.dataset.ci;
  if (a.startsWith('add-') && a !== 'add-pool') { C[a.slice(4)].push({ len: '', qty: a === 'add-parts' ? '1' : '' }); persist(); renderCut(host, cb); }
  else if (a === 'del-parts' || a === 'del-stocks') { const k = a.slice(4); C[k].splice(i, 1); if (!C[k].length) C[k].push({ len: '', qty: k === 'parts' ? '1' : '' }); persist(); renderCut(host, cb); }
  else if (a === 'del-pool') { pool.splice(i, 1); persist(); renderCut(host, cb); }
  else if (a === 'add-pool') {
    const len = parseNum(C.poolAdd.len), q = Math.floor(parseNum(C.poolAdd.qty) || 1);
    if (len > 0 && q >= 1) { const ex = pool.find(x => x.len === len); if (ex) ex.qty += q; else pool.push({ len, qty: q }); pool.sort((x, y) => y.len - x.len); C.poolAdd = { len: '', qty: '1' }; persist(); renderCut(host, cb); }
  } else if (a === 'quick') {
    const inp = host.querySelector('[data-cs=quick]'), re = /(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+)/gi;
    let m, added = 0;
    const txt = inp.value;
    while ((m = re.exec(txt))) {
      const row = { len: m[1], qty: m[2] };
      const first = C.parts.length === 1 && C.parts[0].len === '';
      if (first) C.parts[0] = row; else C.parts.push(row);
      added++;
    }
    if (added) { persist(); renderCut(host, cb); }
  } else if (a === 'getkgm') { const v = cb.kgPerM?.(); if (v > 0) { C.kgm = String(+v.toFixed(4)); persist(); renderCut(host, cb); } }
  else if (a === 'copy' && lastText) { try { await navigator.clipboard.writeText(lastText); b.classList.add('done'); b.textContent = '✓ ' + t('copied'); setTimeout(() => host && renderCut(host, cb), 900); } catch { prompt('', lastText); } }
  else if (a === 'apply') { applyPlan(); }
  else if (a === 'fire' && fireInfo) { cb.addFire(fireInfo.fire, fireInfo.cur); b.classList.add('done'); b.textContent = '✓ ' + t('c_fire_added'); b.disabled = true; }
});
