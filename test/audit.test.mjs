import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const rd = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('AUDIT_RULES.md var ve zorunlu maddeleri içerir', () => {
  const md = rd('AUDIT_RULES.md').toLowerCase();
  for (const k of ['js/version.js', 'sw.js', 'npm test', 'katalog', 'fizik', 'kara kutu', 'sızıntı', 'trap.js']) assert.ok(md.includes(k), k + ' maddesi eksik');
});

test('index.html: trap.js modülden önce yüklenir', () => {
  const h = rd('index.html'); const a = h.indexOf('js/trap.js'), b = h.indexOf('js/app.js');
  assert.ok(a > 0 && b > 0 && a < b);
});

test('sw.js ASSETS: tüm js, css ve trap/guard/blackbox dahil', () => {
  const sw = rd('sw.js');
  for (const f of readdirSync(new URL('../js/', import.meta.url))) assert.ok(sw.includes(`'js/${f}'`), f + ' ASSETS\'te yok');
});

test('müşteri çıktısı üreten dosyalar sızıntı kontrolünü kullanır', () => {
  assert.match(rd('js/quote-ui.js'), /leakCheck/); assert.match(rd('js/quote-ui.js'), /leak_confirm/);
});

test('renk token\'ları: palet yalnız tepe bloğunda, kontrol kenarlığı ve odak ≥3:1', () => {
  const css = rd('css/app.css'), head = css.split('*{box-sizing')[0];
  assert.equal(/#[0-9a-f]{3,8}\b/i.test(css.slice(head.length).replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter(l => /^(input|select|textarea|\.btn|\.warn|\.fld|\.sheet|\.mic|\.vst|\.vbtns)/.test(l)).join('\n')), false, 'kontrol/uyarı kurallarında sabit hex var');
  const L = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
  const cr = (a, b) => (Math.max(L(a), L(b)) + .05) / (Math.min(L(a), L(b)) + .05);
  const themes = { dark: head.match(/:root\{([^}]*)\}/)[1], light: head.match(/data-theme=light\]\{([^}]*)\}/)[1] };
  for (const [n, blk] of Object.entries(themes)) {
    const v = k => { const h = blk.match(new RegExp('--' + k + ':(#[0-9a-f]{3,6})\\b', 'i'))[1]; return h.length === 4 ? '#' + [...h.slice(1)].map(c => c + c).join('') : h; };
    for (const s of ['bg', 'card', 'in']) { assert.ok(cr(v('bd'), v(s)) >= 3, `${n}: bd/${s}`); assert.ok(cr(v('focus'), v(s)) >= 3, `${n}: focus/${s}`); }
    assert.ok(cr(v('fg'), v('bg')) >= 7 && cr(v('mut'), v('card')) >= 4.5 && cr(v('warn'), v('card')) >= 4.5 && cr(v('acct'), v('card')) >= 4.5, n + ': metin kontrastı');
    assert.ok(cr(v('okfg'), v('ok')) >= 4.5 && cr(v('accfg'), v('acc')) >= 4.5, n + ': dolu düğme metni');
  }
});

test('yazdır müşteri görünümünden üretilir (iç görünüm değil) ve hata yakalanır', () => {
  const src = rd('js/quote-ui.js'), line = src.split('\n').find(l => l.includes("a === 'print'"));
  assert.match(line, /extHtml\(/); assert.doesNotMatch(line, /intHtml\(/); assert.match(line, /catch/);
  assert.doesNotMatch(rd('js/voice-ui.js'), /String\(e\.error\)/, 'ham mikrofon hata kodu gösterilmemeli');
});

test('tanı kaydı: caches yoksa dizi üzerinde .catch çağrılmaz (Promise.resolve fallback)', () => {
  const src = rd('js/app.js'); assert.match(src, /Promise\.resolve\(\[\]\)\)\.catch/); assert.doesNotMatch(src, /: \[\]\)\.catch/);
});
