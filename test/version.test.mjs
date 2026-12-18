import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APP_VERSION } from '../js/version.js';
import { parseRates, fetchRates } from '../js/rates.js';

const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

test('sw.js önbellek sürümü APP_VERSION ile aynı (yayında ikisini birlikte artır)', () => {
  assert.equal(sw.match(/const V = 'procalc-v(\d+)'/)[1], String(APP_VERSION));
});

test('sw.js ASSETS içindeki her js dosyası var ve tüm js dosyaları listeli', async () => {
  const { readdirSync, existsSync } = await import('node:fs');
  const listed = [...sw.matchAll(/'(js\/[^']+\.js)'/g)].map(m => m[1]);
  for (const f of listed) assert.ok(existsSync(new URL('../' + f, import.meta.url)), f);
  const onDisk = readdirSync(new URL('../js/', import.meta.url)).map(f => 'js/' + f);
  for (const f of onDisk) assert.ok(listed.includes(f), f + ' sw ASSETS listesinde yok');
});

test('parseRates: 1 TL = x birim -> 1 birim = kaç TL', () => {
  const r = parseRates({ result: 'success', rates: { USD: 0.019488, EUR: 0.018228 } });
  assert.equal(r.USD, 51.31); assert.equal(r.EUR, 54.86);
});

test('parseRates: bozuk veya makul olmayan veriyi reddeder', () => {
  assert.throws(() => parseRates(null));
  assert.throws(() => parseRates({ result: 'error' }));
  assert.throws(() => parseRates({ result: 'success', rates: { USD: 0.02 } }));          // EUR yok
  assert.throws(() => parseRates({ result: 'success', rates: { USD: 0, EUR: 0.018 } }));
  assert.throws(() => parseRates({ result: 'success', rates: { USD: 5, EUR: 5 } }));     // 0,2 TL: saçma
});

test('fetchRates: http hatasında atar, başarıda kurları döner', async () => {
  await assert.rejects(fetchRates(async () => ({ ok: false, status: 500 })));
  const ok = await fetchRates(async () => ({ ok: true, json: async () => ({ result: 'success', rates: { USD: 0.02, EUR: 0.018 } }) }));
  assert.equal(ok.USD, 50); assert.equal(ok.EUR, 55.56);
});
