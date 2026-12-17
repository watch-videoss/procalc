# ProCalc

Metal / atölye için çevrimdışı çalışan PWA: ağırlık ve maliyet hesabı, sesli giriş, 1D kesim optimizasyonu, teklif.
Sunucu yok; veriler yalnızca cihazda (`localStorage`). Derleme gerekmez.

## Yerelde çalıştırma ve test
```
npm test            # 63 test (Node 20+)
python3 -m http.server 8080   # sonra http://localhost:8080
```

## Yayınlama (statik, ücretsiz)
Yayınlanacak dosyalar: `index.html`, `css/`, `js/`, `sw.js`, `manifest.webmanifest`, `icon*.png`, `icon.svg`, `apple-touch-icon.png`
(`test/`, `handoff/`, `*.md` gerekmez; `procalc-site.zip` yalnızca bunları içerir.)

**Netlify (en kolay):** app.netlify.com → Add new site → Deploy manually → `procalc-site.zip` içindeki klasörü sürükleyin.
**GitHub Pages:** yeni depo → dosyaları yükle → Settings → Pages → Branch: `main` / root. (`.nojekyll` hazır.)

HTTPS gereklidir (iki servis de sağlar); servis çalışanı ve "ana ekrana ekle" yalnızca HTTPS'te çalışır.

## Yayın sonrası kontrol listesi (telefonda)
1. Siteyi açın, Hesap sekmesinde bir hesap yapın.
2. Tarayıcı menüsünden "Ana ekrana ekle / Uygulamayı yükle".
3. Uçak modunda açın: hesap, kesim, teklif çalışmalı.
4. 🎤 düğmesiyle sesli giriş deneyin (mikrofon izni; Chrome/Android ve Safari/iOS'ta Web Speech değişebilir, yazarak giriş her zaman çalışır).
5. Ayarlar'dan kurları ve firma bilgisini girin.

Güncelleme yayınlarken `sw.js` içindeki `V` sürümünü artırın.
