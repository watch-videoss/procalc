/* Kara kutu yakalayıcı (klasik betik, modüllerden ÖNCE yüklenir: modül yükleme hatalarını da görür).
   Yakalanmayan hata, reddedilen promise ve yüklenemeyen betik/stil kaydını yerel listeye yazar (procalc.blackbox, en çok 30).
   Kullanıcı verisi (hesap, teklif, müşteri) kaydedilmez; yalnız hata metni, sürüm ve ekran/cihaz bilgisi. Hiçbir şey dışarı gönderilmez. */
(function () {
  var KEY = 'procalc.blackbox', MAX = 30;
  function rec(kind, msg, stack) {
    try {
      var de = document.documentElement, l = JSON.parse(localStorage.getItem(KEY) || '[]');
      var e = {
        ts: Date.now(), kind: kind, msg: String(msg == null ? '' : msg).slice(0, 300), stack: String(stack || '').slice(0, 600),
        ver: window.__pcVer || null, screen: de.getAttribute('data-screen'), lang: de.lang || null,
        vw: window.innerWidth, vh: window.innerHeight, dpr: window.devicePixelRatio || 1, online: navigator.onLine
      };
      var last = l[l.length - 1];
      if (last && last.kind === e.kind && last.msg === e.msg && e.ts - last.ts < 2000) { last.n = (last.n || 1) + 1; last.ts = e.ts; }
      else l.push(e);
      if (l.length > MAX) l = l.slice(-MAX);
      localStorage.setItem(KEY, JSON.stringify(l));
    } catch (x) { /* depolama dolu/kapalı: sessizce geç */ }
  }
  window.__pcRec = rec;
  window.addEventListener('error', function (ev) {
    var t = ev.target;
    if (t && t !== window && (t.src || t.href)) rec('resource', 'yüklenemedi: ' + (t.src || t.href), '');   // betik/stil yüklenemedi
    else rec('error', ev.message || 'error', (ev.error && ev.error.stack) || ((ev.filename || '') + ':' + (ev.lineno || '') + ':' + (ev.colno || '')));
  }, true);
  window.addEventListener('unhandledrejection', function (ev) {
    var r = ev.reason;
    rec('promise', (r && r.message) || r, (r && r.stack) || '');
  });
})();
