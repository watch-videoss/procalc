# ProCalc denetim kuralları

Her sürümden önce bu maddeler sağlanır. Biri bozulursa push edilmez.

## 1. Test kapısı
- `npm test` tamamen geçmeden commit/push yok. Kırmızı testi silmek veya gevşetmek yok: önce neden kırıldığı bulunur.
- Yeni test dosyası `package.json` içindeki `test` komutuna elle eklenir (dizin taraması yok, eklenmeyen test hiç çalışmaz).
- Yeni özellik, kendi testiyle birlikte gelir. Hata düzeltmesi, hatayı yakalayan bir testle birlikte gelir.
- Testler ağa, saate veya tarayıcıya bağlı olmaz (saf mantık; `trap.js` testi sahte ortamda çalışır).

## 2. Sürüm eşleşmesi
- `js/version.js` içindeki `APP_VERSION` ile `sw.js` içindeki `procalc-vN` aynı sayıdır; ikisi birlikte artırılır.
- `js/` altındaki her dosya `sw.js` `ASSETS` listesindedir (çevrimdışı çalışma için). Yeni dosya = listeye ekle.
- `index.html` içinde `js/trap.js`, `js/app.js` modülünden ÖNCE yüklenir (yükleme hatalarını da yakalaması için).
- Push sonrası canlı `sw.js` içinde yeni `procalc-vN` görülmeden "yayında" denmez.
- Test: `test/version.test.mjs`, `test/audit.test.mjs`.

## 3. Fizik ve katalog sapması
- Katalog (`js/catalog.js`, `js/data.js` STD) değeri ile geometri formülü arasındaki sapma köşebentte −%1 ile +%4,5 aralığında kalır; dışına çıkan satır yanlış girilmiştir (40×20×4 böyle düzeltildi: 1,77).
- STD tabloları (IPE/HEA/HEB/NPU) boyutla birlikte artar (tek istisna NPU 60 = 5,07; NPU 50 = 5,59); bilinen referanslar sabit: IPE 200 = 22,4 · HEA 200 = 42,3 · HEB 200 = 61,3 kg/m.
- Malzeme değişince kg yoğunlukla orantılı ölçeklenir (çelik 7,85 referans). 187 profil×malzeme kombinasyonu sonlu ve > 0 çıkar.
- Katalogda olmayan ölçü formüle düşer; formül sonucu katalogdan %4,5'ten fazla sapamaz.
- Giriş fiziği (`js/guard.js`): negatif/sıfır ölçü, 2×t ≥ en küçük kenar (kutu), 2×t ≥ çap (boru), t ≥ kenar (köşebent/U/T), tel çapı ≥ göz aralığı, delik oranı ≥ %100, adet < 1 → sonuç gösterilmez, alan kırmızı işaretlenir.
- Kur: USD/EUR boş, sıfır veya sayı değilse hesap yapılmaz; Ayarlar'da geçersiz kur kaydedilmez, açılışta varsayılana döner ve kara kutuya yazılır.
- Test: `test/calc.test.mjs`, `test/catalog.test.mjs`, `test/guard.test.mjs`.

- Sayı okuma (`parseNum`): "1.250" = 1250, "1.250,50" = 1250,5. Kur, yoğunluk, kg/m, kerf, % ve metre alanlarında nokta ondalıktır (`dec=true`). Koddan giriş alanına sayı yazılırken `numStr` kullanılır (virgüllü).

## 4. Müşteri çıktısı sızıntısı
- Müşteri görünümü, WhatsApp, kopyala ve yazdır çıktısında maliyet, marj, kâr, alış sözcüğü ve iç tutarlar bulunmaz (fire gösterilse de gizlense de).
- Gönderim anında `leakCheck` çalışır: kalem adı/not/müşteri adında yasak sözcük veya iç tutar çakışması varsa uyarı kutusu çıkar ve gönderimden önce onay istenir.
- Marj %0 iken maliyet = satış fiyatıdır; müşterinin görmesi normal tutar sızıntı sayılmaz.
- Test: `test/quote.test.mjs`, `test/guard.test.mjs`.

## 5. Cihaz içi kara kutu
- `js/trap.js` yakalanmayan hata, reddedilen promise ve yüklenemeyen betik/stili `procalc.blackbox` içine yazar (en çok 30, aynı hata art arda ise sayaç).
- Her kayıtta sürüm (`APP_VERSION`), ekran (`data-screen`), görünüm boyutu, dil, çevrimiçi durumu vardır. Hesap, teklif, müşteri verisi kaydedilmez; hiçbir şey dışarı gönderilmez.
- Ayarlar > "Tanı Kaydını Kopyala" raporu panoya alır (pano yoksa kutuda gösterir); "Temizle" listeyi siler.
- Yakalayıcı kendi hatasıyla uygulamayı düşüremez (depolama dolu/bozuk dahil).
- Test: `test/blackbox.test.mjs`.

## 6. Yayın sırası
1. Kod + test, 2. `APP_VERSION` ve `sw.js` birlikte artır, 3. `npm test` yeşil, 4. temiz Pages klonunun var olduğunu doğrula, 5. push, 6. canlı sürümü doğrula.
