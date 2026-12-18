const V = 'procalc-v13';
const ASSETS = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png',
  'js/app.js', 'js/calc.js', 'js/data.js', 'js/i18n.js', 'js/store.js', 'js/features.js', 'js/preview.js', 'js/voice-parse.js', 'js/voice-ui.js', 'js/cutting.js', 'js/cutting-ui.js', 'js/quote.js', 'js/quote-ui.js', 'js/rates.js', 'js/version.js', 'js/home.js', 'js/catalog.js', 'js/guard.js', 'js/blackbox.js', 'js/trap.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Ağ öncelikli (güncel kalsın), çevrimdışıyken önbellek.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => {
    const copy = r.clone(); caches.open(V).then(c => c.put(e.request, copy)); return r;
  }).catch(() => caches.match(e.request).then(m => m || caches.match('index.html'))));
});
