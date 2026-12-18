import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { KEY, MAX, readLog, clearLog, formatReport } from '../js/blackbox.js';
import { APP_VERSION } from '../js/version.js';

// trap.js'i sahte tarayıcı ortamında çalıştır (klasik betik: modüller yüklenmeden hata yakalar)
function sandbox() {
  const store = {}, ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const handlers = {}, attrs = { 'data-screen': 'calc/calc' };
  const win = { addEventListener: (t, f) => { (handlers[t] ||= []).push(f); }, innerWidth: 390, innerHeight: 844, devicePixelRatio: 2, __pcVer: APP_VERSION };
  const ctx = { window: win, document: { documentElement: { lang: 'tr', getAttribute: k => attrs[k] ?? null } }, navigator: { onLine: true }, localStorage: ls, console };
  win.window = win; vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL('../js/trap.js', import.meta.url), 'utf8'), ctx);
  return { ls, handlers, win };
}

test('trap.js ve blackbox.js aynı anahtarı/sınırı kullanır', () => {
  assert.equal(KEY, 'procalc.blackbox'); assert.equal(MAX, 30);
  const src = readFileSync(new URL('../js/trap.js', import.meta.url), 'utf8');
  assert.match(src, /KEY = 'procalc\.blackbox'/); assert.match(src, /MAX = 30/);
});

test('yakalanmayan hata kaydedilir: sürüm, ekran, görünüm bilgisiyle', () => {
  const s = sandbox();
  s.handlers.error[0]({ message: 'x is not defined', error: { stack: 'ReferenceError: x\n at a.js:1' }, target: s.win });
  const log = readLog(s.ls); assert.equal(log.length, 1);
  assert.deepEqual([log[0].kind, log[0].msg, log[0].ver, log[0].screen, log[0].vw, log[0].vh, log[0].dpr, log[0].lang], ['error', 'x is not defined', APP_VERSION, 'calc/calc', 390, 844, 2, 'tr']);
  assert.match(log[0].stack, /ReferenceError/);
});

test('reddedilen promise ve yüklenemeyen betik kaydedilir', () => {
  const s = sandbox();
  s.handlers.unhandledrejection[0]({ reason: new Error('ağ koptu') });
  s.handlers.unhandledrejection[0]({ reason: 'düz metin' });
  s.handlers.error[0]({ target: { src: 'https://x/js/app.js' }, message: undefined });
  const log = readLog(s.ls);
  assert.deepEqual(log.map(e => e.kind), ['promise', 'promise', 'resource']);
  assert.equal(log[0].msg, 'ağ koptu'); assert.equal(log[1].msg, 'düz metin'); assert.match(log[2].msg, /app\.js/);
});

test('aynı hata art arda gelirse tek kayıt + sayaç; liste en çok 30', () => {
  const s = sandbox();
  for (let i = 0; i < 5; i++) s.handlers.error[0]({ message: 'döngü hatası', target: s.win });
  assert.equal(readLog(s.ls).length, 1); assert.equal(readLog(s.ls)[0].n, 5);
  for (let i = 0; i < 50; i++) s.handlers.error[0]({ message: 'hata ' + i, target: s.win });
  const log = readLog(s.ls); assert.equal(log.length, 30); assert.equal(log.at(-1).msg, 'hata 49');
});

test('depolama bozuk/dolu olsa da yakalayıcı uygulamayı düşürmez', () => {
  const s = sandbox(); s.ls.setItem(KEY, '{bozuk json');
  assert.doesNotThrow(() => s.handlers.error[0]({ message: 'a', target: s.win }));
  assert.deepEqual(readLog({ getItem: () => '{bozuk' }), []);
  s.ls.setItem = () => { throw new Error('QuotaExceeded'); };
  assert.doesNotThrow(() => s.handlers.error[0]({ message: 'b', target: s.win }));
});

test('rapor: sürüm, önbellek, ekran bilgisi; kullanıcı verisi yok; temizle çalışır', () => {
  const s = sandbox(); s.handlers.error[0]({ message: 'boom', target: s.win });
  const txt = formatReport(readLog(s.ls), { swCache: 'procalc-v' + APP_VERSION, lang: 'tr', screen: 'quote', vw: 390, vh: 844, dpr: 2, online: true, standalone: false, ua: 'UA' });
  for (const k of [`Sürüm: v${APP_VERSION}`, `procalc-v${APP_VERSION}`, 'Ekran: quote', '390x844 @2x', 'Kayıt sayısı: 1', 'boom', 'calc/calc']) assert.ok(txt.includes(k), k);
  assert.ok(formatReport([], {}).includes('kayıt yok'));
  clearLog(s.ls); assert.deepEqual(readLog(s.ls), []);
});

test('farklı sürümden kayıt varsa rapor not düşer', () => {
  const txt = formatReport([{ ts: 1, kind: 'error', msg: 'e', ver: APP_VERSION - 1 }], {});
  assert.match(txt, /farklı sürümden/);
});
