// Teklif sekmesi: kalemler, ek ücretler, iç/dış görünüm, paylaşım, yazdır, kayıtlı teklifler.
import { calcQuote, quoteNo, validUntil } from './quote.js';
import { parseNum, fmt, convertMoney } from './calc.js';
import { validateQuote, leakCheck } from './guard.js';
import { APP_VERSION } from './version.js';
import { CURRENCIES } from './data.js';
import { t, getLang } from './i18n.js';
import { load, save } from './store.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ymd = d => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

let Q = load('quote', null);
let mode = load('quoteMode', 'ext');           // 'int' | 'ext'
let host = null, getCtx = () => ({ rates: { TRY: 1 }, outCur: 'TRY', company: {} });

function newQuote(cur) {
  const now = new Date(), d = ymd(now), seq = load('quoteSeq', { d: '', n: 0 });
  const n = seq.d === d ? seq.n + 1 : 1;
  save('quoteSeq', { d, n });
  return { id: Date.now().toString(36), no: quoteNo(now, n), ts: Date.now(), cur, customer: '', validDays: '15', items: [], labor: '', shipping: '', fire: '', fireShow: false, marginPct: '', discountPct: '', vatPct: '20', notes: '' };
}
const persist = () => save('quote', Q);
function ensure() { if (!Q) { Q = newQuote(getCtx().outCur); persist(); } }

/** Kesim planından fire maliyetini teklife yazar (varsa değiştirir). cost: ctx.outCur cinsinden. */
export function addQuoteFire(cost, cur, ctx) {
  if (ctx) getCtx = () => ctx;
  ensure();
  Q.fire = String(Math.round(convertMoney(cost, cur, Q.cur, getCtx().rates) * 100) / 100);
  persist();
}

/** Dışarıdan (Hesap / Sesli giriş) kalem ekler. */
export function addQuoteItem(item, ctx) {
  if (ctx) getCtx = () => ctx;
  ensure();
  Q.items.push({ label: '', qty: '1', unitCost: '', cur: Q.cur, unitKg: 0, ...item });
  persist();
}

export function renderQuote(hostEl, ctxFn) {
  host = hostEl; if (ctxFn) getCtx = ctxFn;
  ensure();
  const c = getCtx();
  host.innerHTML = `
  <section class="card"><div class="row2">
    <label class="fld"><span>${t('q_no')}</span><input data-qs="no" value="${esc(Q.no)}"></label>
    <label class="fld"><span>${t('q_customer')}</span><input data-qs="customer" value="${esc(Q.customer)}" autocomplete="off"></label></div>
    <div class="row2"><label class="fld"><span>${t('q_valid')}</span><input data-qs="validDays" inputmode="numeric" value="${esc(Q.validDays)}"></label>
    <label class="fld"><span>${t('currency')}</span><select data-qs="cur">${CURRENCIES.map(x => `<option${x === Q.cur ? ' selected' : ''}>${x}</option>`).join('')}</select></label></div></section>
  <section class="card"><h3>${t('q_items')}</h3><div id="qitems">${itemsHtml()}</div>
    <div class="btns"><button class="btn" data-qb="addrow">${t('q_add_row')}</button></div></section>
  <section class="card"><div class="row3">
    <label class="fld"><span>${t('q_labor')} (${Q.cur})</span><input data-qs="labor" inputmode="decimal" value="${esc(Q.labor)}"></label>
    <label class="fld"><span>${t('q_ship')} (${Q.cur})</span><input data-qs="shipping" inputmode="decimal" value="${esc(Q.shipping)}"></label>
    <label class="fld"><span>${t('q_vat')}</span><input data-qs="vatPct" inputmode="decimal" value="${esc(Q.vatPct)}"></label></div>
    <div class="row2"><label class="fld"><span>${t('q_margin')}</span><input data-qs="marginPct" inputmode="decimal" placeholder="0" value="${esc(Q.marginPct)}"></label>
    <label class="fld"><span>${t('q_discount')}</span><input data-qs="discountPct" inputmode="decimal" placeholder="0" value="${esc(Q.discountPct)}"></label></div>
    <label class="fld" style="margin-top:10px"><span>${t('q_fire')} (${Q.cur})</span><input data-qs="fire" inputmode="decimal" placeholder="0" value="${esc(Q.fire)}"></label>
    <label class="chk"><input type="checkbox" data-qs="fireShow" ${Q.fireShow ? 'checked' : ''}> ${t('q_fire_show')}</label>
    <label class="fld" style="margin-top:10px"><span>${t('q_notes')}</span><textarea data-qs="notes" rows="2">${esc(Q.notes)}</textarea></label></section>
  <div class="seg"><button class="${mode === 'ext' ? 'on' : ''}" data-qb="mode-ext">${t('q_ext')}</button><button class="${mode === 'int' ? 'on' : ''}" data-qb="mode-int">${t('q_int')}</button></div>
  <div id="qwarn" aria-live="polite"></div>
  <section class="card" id="qres"></section>
  <div class="btns"><button class="btn pri" data-qb="wa">${t('q_wa')}</button><button class="btn" data-qb="copy">${t('q_copy')}</button>
    ${navigator.share ? `<button class="btn" data-qb="share">${t('q_share')}</button>` : ''}<button class="btn" data-qb="print">${t('q_print')}</button></div>
  <div class="btns"><button class="btn" data-qb="save">${t('q_save')}</button><button class="btn danger" data-qb="new">${t('q_new')}</button></div>
  <section class="card" style="margin-top:12px"><h3>${t('q_saved_list')}</h3>${savedHtml()}</section>`;
  update();
}

function itemsHtml() {
  if (!Q.items.length) return `<p class="hint">${t('q_empty')}</p>`;
  return Q.items.map((it, i) => `<div class="qrow" data-row="${i}">
    <input class="ql" data-qi="${i}" data-qf="label" placeholder="${t('q_item')}" value="${esc(it.label)}">
    <div class="qline"><label class="fld"><span>${t('qty')}</span><input data-qi="${i}" data-qf="qty" inputmode="numeric" value="${esc(it.qty)}"></label>
    <label class="fld"><span>${t('price')} (${esc(it.cur)})</span><input data-qi="${i}" data-qf="unitCost" inputmode="decimal" placeholder="0" value="${esc(it.unitCost)}"></label>
    <b data-qt="${i}"></b><button class="x" data-qb="del" data-qi="${i}" aria-label="${t('del')}">✕</button></div></div>`).join('');
}

function savedHtml() {
  const list = load('quotes', []);
  if (!list.length) return `<p class="hint">—</p>`;
  const ctx = getCtx();
  return `<ul class="hist">` + list.map(q => {
    const c = calcQuote(q, ctx.rates, q.cur);
    return `<li><button class="hbtn" data-qb="open" data-qid="${q.id}"><b>${esc(q.no)}${q.customer ? ' · ' + esc(q.customer) : ''}</b><span>${fmt(c.total, 2, getLang())} ${q.cur} · ${q.items.length} ${t('q_items').toLowerCase()}</span><i>${new Date(q.ts).toLocaleDateString(getLang() === 'tr' ? 'tr-TR' : 'en-GB')}</i></button>
    <button class="x" data-qb="delsaved" data-qid="${q.id}" aria-label="${t('del')}">✕</button></li>`;
  }).join('') + '</ul>';
}

// ---------- Görünümler ----------
const EX = { labor: 'q_labor', shipping: 'q_ship', fire: 'q_fire_line' };
function warnBtn(b, msg) { b.textContent = '⚠ ' + msg; b.classList.add('danger'); setTimeout(() => host && renderQuote(host), 3000); }
const BRAND = `ProCalc · v${APP_VERSION}`;   // evrak, WhatsApp ve paylaşım kartlarında aynı marka satırı
const money = (n, cur) => `${fmt(n, 2, getLang())} ${cur}`;
const dateStr = d => d.toLocaleDateString(getLang() === 'tr' ? 'tr-TR' : 'en-GB');

function extHtml(q, c, ctx) {
  const co = ctx.company || {}, lang = getLang();
  const rows = c.lines.map(l => `<tr><td>${esc(l.label)}</td><td class="n">${fmt(l.qty, 3, lang)}</td><td class="n">${fmt(l.unitSell, 2, lang)}</td><td class="n">${fmt(l.sell, 2, lang)}</td></tr>`).join('')
    + c.extras.map(e => `<tr><td>${t(EX[e.key])}</td><td></td><td></td><td class="n">${fmt(e.sell, 2, lang)}</td></tr>`).join('');
  return `<div class="qdoc"><div class="qhead">${co.logo ? `<img src="${esc(co.logo)}" alt="">` : ''}<div class="qco"><b>${esc(co.name || 'ProCalc')}</b>${co.phone ? `<br>${esc(co.phone)}` : ''}</div>
    <div class="qmeta"><b>${t('q_title')} ${esc(q.no)}</b><br>${dateStr(new Date(q.ts))}${q.customer ? `<br>${esc(q.customer)}` : ''}</div></div>
    <table><thead><tr><th>${t('q_item')}</th><th class="n">${t('qty')}</th><th class="n">${t('q_col_unit')}</th><th class="n">${t('q_col_amount')} (${c.cur})</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="qtot"><div><span>${t('q_subtotal')}</span><b>${money(c.priced, c.cur)}</b></div>
    ${c.discount > 0 ? `<div><span>${t('q_discount')} (%${fmt(c.discountPct, 2, lang)})</span><b>− ${money(c.discount, c.cur)}</b></div>` : ''}
    ${c.vatPct > 0 ? `<div><span>${t('q_vat')} (%${fmt(c.vatPct, 2, lang)})</span><b>${money(c.vat, c.cur)}</b></div>` : ''}
    <div class="grand"><span>${t('q_total')}</span><b>${money(c.total, c.cur)}</b></div></div>
    <p class="qnote">${t('q_valid_until')}: ${dateStr(validUntil(q.ts, q.validDays))}</p>${q.notes ? `<p class="qnote">${esc(q.notes).replace(/\n/g, '<br>')}</p>` : ''}<p class="qbrand">${BRAND}</p></div>`;
}

function intHtml(q, c) {
  const st = (k, v, cls = '') => `<div class="stat ${cls}"><span>${t(k)}</span><b>${v}</b></div>`;
  const missing = c.lines.some(l => !l.priced) ? `<div class="warn">⚠ ${t('q_price_missing')}</div>` : '';
  return `<div class="stats">${st('q_cost_mat', money(c.materialCost, c.cur))}${c.fireCost > 0 ? st('q_fire', money(c.fireCost, c.cur)) : ''}${st('q_cost_total', money(c.baseCost, c.cur))}
    ${st('q_margin_amt', '+ ' + money(c.marginAmt, c.cur))}${st('q_discount', '− ' + money(c.discount, c.cur))}
    ${st('q_net', money(c.net, c.cur))}${st('q_vat', money(c.vat, c.cur))}
    ${st('q_profit', money(c.profit, c.cur) + ` <small>(${fmt(c.profitPct, 1, getLang())} %)</small>`, 'wide')}
    ${st('q_total', money(c.total, c.cur), 'wide')}${c.totalKg > 0 ? st('q_weight', `${fmt(c.totalKg, 1, getLang())} kg`) : ''}</div>${missing}`;
}

function textOf(q, c, ctx) {
  const co = ctx.company || {}, f = n => fmt(n, 2, getLang());
  const L = [`*${co.name || 'ProCalc'}* — ${t('q_title')} ${q.no}`];
  if (co.phone) L.push(co.phone);
  if (q.customer) L.push(`${t('q_customer')}: ${q.customer}`);
  L.push('');
  c.lines.forEach((l, i) => L.push(`${i + 1}) ${l.label} — ${fmt(l.qty, 3, getLang())} × ${f(l.unitSell)} = ${f(l.sell)} ${c.cur}`));
  c.extras.forEach(e => L.push(`${t(EX[e.key])}: ${f(e.sell)} ${c.cur}`));
  L.push('', `${t('q_subtotal')}: ${f(c.priced)} ${c.cur}`);
  if (c.discount > 0) L.push(`${t('q_discount')} (%${fmt(c.discountPct, 2, getLang())}): -${f(c.discount)} ${c.cur}`);
  if (c.vatPct > 0) L.push(`${t('q_vat')} (%${fmt(c.vatPct, 2, getLang())}): ${f(c.vat)} ${c.cur}`);
  L.push(`*${t('q_total')}: ${f(c.total)} ${c.cur}*`, `${t('q_valid_until')}: ${dateStr(validUntil(q.ts, q.validDays))}`);
  if (q.notes) L.push('', q.notes);
  L.push('', `_${BRAND}_`);
  return L.join('\n');
}

function update() {
  const el = host?.querySelector('#qres');
  if (!el) return;
  const ctx = getCtx(), c = calcQuote(Q, ctx.rates, Q.cur);
  c.lines.forEach((l, i) => {
    const b = host.querySelector(`[data-qt="${i}"]`); if (b) b.textContent = money(l.cost, c.cur);
    host.querySelector(`[data-row="${i}"]`)?.classList.toggle('miss', !l.priced);
  });
  el.innerHTML = mode === 'int' ? intHtml(Q, c) : extHtml(Q, c, ctx);
  const w = host.querySelector('#qwarn'); if (!w) return;
  const iss = validateQuote(Q, ctx.rates), msgs = iss.map(i => (i.lvl === 'err' ? '⚠ ' : '⚠ ') + issueText(i));
  if (c.lines.length && c.profit < 0 && c.net > 0) msgs.push('⚠ ' + t('g_loss'));
  const lk = leakOf(Q, c, ctx);
  w.innerHTML = msgs.map(m => `<div class="warn${iss.length ? ' bad' : ''}" role="alert">${esc(m)}</div>`).join('')
    + (lk.any ? `<div class="warn bad" role="alert"><b>⚠ ${t('leak_title')}</b><br>${lk.words.length ? `${t('leak_word')}: ${esc(lk.words.join(', '))}<br>` : ''}${lk.numbers.length ? `${t('leak_num')}: ${esc(lk.numbers.join(', '))}<br>` : ''}<small>${t('leak_hint')}</small></div>` : '');
}
const QL = { labor: 'q_labor', shipping: 'q_ship', fire: 'q_fire' };
const issueText = i => t(i.code).replace('{f}', QL[i.f] ? t(QL[i.f]) : i.f).replace('{x}', i.x ?? '');
/** Müşteriye giden tüm metinde iç bilgi (maliyet/marj sözcüğü veya iç tutar) var mı. */
function leakOf(q, c, ctx) {
  const visible = [...c.lines.flatMap(l => [l.sell, l.unitSell]), ...c.extras.map(e => e.sell), c.priced, c.discount, c.net, c.vat, c.total];
  const secret = [c.materialCost, c.fireCost, c.baseCost, c.marginAmt, c.profit, ...c.lines.flatMap(l => [l.cost, l.qty > 0 ? l.cost / l.qty : 0]), ...c.extras.map(e => e.cost)];
  return leakCheck(textOf(q, c, ctx), secret, visible);
}

// ---------- Olaylar (yalnız data-qs / data-qi / data-qb) ----------
document.addEventListener('input', e => {
  const el = e.target;
  if (!host) return;
  if (el.dataset.qi !== undefined) { Q.items[+el.dataset.qi][el.dataset.qf] = el.value; persist(); update(); }
  else if (el.dataset.qs && el.type !== 'checkbox') { Q[el.dataset.qs] = el.value; persist(); update(); }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (host && el.dataset.qs === 'cur') { Q.cur = el.value; persist(); renderQuote(host); }
  else if (host && el.dataset.qs === 'fireShow') { Q.fireShow = el.checked; persist(); update(); }
});

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-qb]');
  if (!b || !host) return;
  const a = b.dataset.qb, ctx = getCtx();
  const flash = msg => { b.classList.add('done'); b.textContent = '✓ ' + msg; b.disabled = true; setTimeout(() => host && renderQuote(host), 900); };
  if (a === 'addrow') { Q.items.push({ label: '', qty: '1', unitCost: '', cur: Q.cur, unitKg: 0 }); persist(); renderQuote(host); }
  else if (a === 'del') { Q.items.splice(+b.dataset.qi, 1); persist(); renderQuote(host); }
  else if (a === 'mode-ext' || a === 'mode-int') { mode = a.slice(5); save('quoteMode', mode); renderQuote(host); }
  else if (a === 'save') {
    const list = load('quotes', []), i = list.findIndex(x => x.id === Q.id), snap = JSON.parse(JSON.stringify(Q));
    if (i >= 0) list[i] = snap; else list.unshift(snap);
    save('quotes', list.slice(0, 100)); flash(t('saved'));
  } else if (a === 'new') {
    if (Q.items.length && !confirm(t('q_confirm_new'))) return;
    Q = newQuote(ctx.outCur); persist(); renderQuote(host);
  } else if (a === 'open') {
    const q = load('quotes', []).find(x => x.id === b.dataset.qid);
    if (q) { Q = JSON.parse(JSON.stringify(q)); persist(); renderQuote(host); window.scrollTo(0, 0); }
  } else if (a === 'delsaved') { save('quotes', load('quotes', []).filter(x => x.id !== b.dataset.qid)); renderQuote(host); }
  else {
    const c = calcQuote(Q, ctx.rates, Q.cur), text = textOf(Q, c, ctx);
    if (leakOf(Q, c, ctx).any && !confirm(t('leak_confirm'))) return;   // müşteri çıktısında iç bilgi şüphesi
    if (a === 'wa') window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
    else if (a === 'copy') { try { await navigator.clipboard.writeText(text); flash(t('copied')); } catch { prompt('', text); } }
    else if (a === 'share') { try { await navigator.share({ title: `${t('q_title')} ${Q.no}`, text }); } catch (err) { if (err?.name !== 'AbortError') warnBtn(b, t('share_fail')); } }   // iptal sessiz, gerçek hata uyarılır
    else if (a === 'print') { try { document.getElementById('pdoc').innerHTML = extHtml(Q, c, ctx); window.print(); } catch { warnBtn(b, t('print_fail')); } }
  }
});
