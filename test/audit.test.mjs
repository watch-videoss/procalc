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
