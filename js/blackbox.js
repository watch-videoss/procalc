// Cihaz içi kara kutu: trap.js'in yazdığı kaydı okur, rapor metnine çevirir. Sürüm ve ekran bilgisi kayda girer.
import { APP_VERSION } from './version.js';

export const KEY = 'procalc.blackbox';
export const MAX = 30;
if (typeof window !== 'undefined') window.__pcVer = APP_VERSION;     // trap.js bundan sonraki kayıtlara sürümü yazar

export const readLog = (storage = globalThis.localStorage) => { try { return JSON.parse(storage.getItem(KEY) || '[]'); } catch { return []; } };
export const clearLog = (storage = globalThis.localStorage) => storage.removeItem(KEY);

/** Uygulamanın kendi yakaladığı (try/catch) sorunlar için: trap ile aynı kayıt biçimi. */
export const record = (kind, msg, stack = '') => { if (typeof window !== 'undefined' && window.__pcRec) window.__pcRec(kind, msg, stack); };

const pad = n => String(n).padStart(2, '0');
const when = ts => { const d = new Date(ts); return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };

/** env: { swCache, lang, screen, vw, vh, dpr, online, standalone, ua }. Yalnız teknik bilgi; hesap/teklif içeriği yok. */
export function formatReport(log, env = {}) {
  const L = [
    'ProCalc tanı kaydı',
    `Sürüm: v${APP_VERSION} · SW önbelleği: ${env.swCache || '?'} · Dil: ${env.lang || '?'} · Ekran: ${env.screen || '?'}`,
    `Görünüm: ${env.vw || '?'}x${env.vh || '?'} @${env.dpr || 1}x · Çevrimiçi: ${env.online ? 'evet' : 'hayır'} · Ana ekrandan: ${env.standalone ? 'evet' : 'hayır'}`,
    `Tarayıcı: ${env.ua || '?'}`,
    `Kayıt sayısı: ${log.length}`,
  ];
  if (log.length && log.some(e => e.ver && e.ver !== APP_VERSION)) L.push(`Not: bazı kayıtlar farklı sürümden (şimdiki v${APP_VERSION}).`);
  log.forEach((e, i) => {
    L.push('', `[${i + 1}] ${when(e.ts)} · ${e.ver ? 'v' + e.ver : 'sürüm?'} · ${e.kind}${e.n > 1 ? ` ×${e.n}` : ''} · ${e.screen || '?'} · ${e.vw || '?'}x${e.vh || '?'}`, `    ${e.msg}`);
    if (e.stack) L.push(...e.stack.split('\n').slice(0, 4).map(s => '    ' + s.trim()));
  });
  if (!log.length) L.push('', '(kayıt yok: yakalanmamış hata görülmedi)');
  return L.join('\n');
}
