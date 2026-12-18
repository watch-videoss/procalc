# ProCalc – Karar Notları

Mimari: bağımlılıksız, derleme gerektirmeyen çevrimdışı PWA (ES modülleri). `python3 -m http.server 8080` ile çalışır; test: `npm test` (Node ≥ 20).

| Konu | Karar |
|---|---|
| Platform | PWA (telefon öncelikli, büyük dokunma alanları, koyu/yüksek kontrast tema) |
| Dil | TR + EN (`js/i18n.js`), yeni dil eklemek tek sözlük |
| Veri | Yalnızca cihazda (`localStorage`, `js/store.js`); JSON dışa/içe aktarma |
| Kurlar | Elle girilir (varsayılan USD 51,31, EUR 54,86 (TCMB döviz satış, 17.12.2026); Ayarlar'dan elle güncellenir, tarih gösterilir) |
| Fiyat esası | kg / m / adet (sacda m² da) |
| Kutu profil | Köşe yuvarlatması düşülür (dış 1.5t, iç 0.5t); katalog değerine ≈ %1-2 yakın |
| Standart profiller | IPE/HEA/HEB/NPU kg/m tablosu (çelik); diğer malzemede yoğunluk oranıyla ölçeklenir |
| Sezgisel kesit | U/T/L profilleri basit kesit formülüyle (fillet yok) – "basit" diye etiketlendi |
| Pro altyapısı | `js/features.js` bayrakları; v1'de hepsi serbest, Pro kilidi kapalı |
| Kesim (Adım 3) | Sezgisel FFD/BFD + yerel iyileştirme, kerf 3 mm, çoklu stok boyu, artık havuzu veri modeli (bkz. handoff) |
| Ses (Adım 2) | Tarayıcı Web Speech API, her zaman onay kartı, otomatik onay yok |
| Teklif (Adım 4) | KDV %20, işçilik/marj/nakliye/iskonto, iç/dış çift görünüm, WhatsApp/metin + yazdır-PDF |
| Yayın | Önce statik web (GitHub Pages/Netlify); hesap açılışında şifre/2FA kullanıcıda |

## Durum
- [x] Adım 1: Hesap motoru + arayüz + geçmiş + ayarlar + PWA (13 birim testi geçiyor)
- [x] Adım 2: Sesli giriş + onay katmanı (24 ayrıştırıcı testi; mikrofon gerçek cihazda denenmedi)
- [x] Adım 3: Kesim optimizasyonu (15 algoritma testi; artık havuzu v1: elle ekle, plan işlenince düş/ekle)
- [x] Adım 4: Teklif/sipariş özeti (10 hesap testi; iç/dış görünüm, WhatsApp/kopyala/paylaş/yazdır, kayıtlı teklifler, firma bilgisi)

## Canlı adres
https://watch-videoss.github.io/procalc/ (GitHub Pages, depo: watch-videoss/procalc, dal: main). Güncelleme: dosyaları değiştirip `sw.js` içindeki `V` sürümünü artırın ve push edin.

## v1 donduruldu (18.12.2026, sürüm 11)
Canlı: https://watch-videoss.github.io/procalc/ · depo etiketi: v1.0 · paylaşım paketi: share/

## v2 fikirleri (yapılmadı, yalnız not)
- Köşebent/U/T için katalog (yarıçaplı) ağırlık tablosu seçeneği (şimdi sade geometri, köşebentte ~%1,4 sapma)
- Kesimde kenar/saç kesimi (2B plaka yerleşimi) ve parça başına etiket çıktısı
- Tedarikçi fiyat listeleri ve fiyat geçmişi, tek dokunuşla "bu fiyatla teklif"
- Müşteri/teklif durumu takibi (gönderildi, onaylandı), tekrar eden müşteriler
- PDF'i doğrudan dosya olarak paylaşma, firma logosuyla şablon seçenekleri
- Bulut yedek / çok cihaz (Pro bayrağı: cloudSync), ekip kullanıcıları
- Ses: cihaz dışı tanıma ile aksan dayanıklılığı, "geri al" komutu
- Kurun otomatik güncellenmesi ve kur tarihi uyarısı

## v2 defteri (KİLİTLİ: pilot ve v1.1 kapanışına kadar açılmaz)
Bu maddeler bilinçli olarak yapılmıyor: PDF motoru, marangozluk yoğunluk seti, katalog tablolarının genişletilmesi (U/T), tedarikçi fiyat listeleri, marka ismi değişikliği (Kesit/Profix adayları ertelendi; vitrin: "ProCalc — Sesli Kesim, Fire & Teklif"), Play/TWA paketi.
Değişmezler: GitHub Pages adresi `/procalc/`, manifest `id: "./"`, localStorage ön eki `procalc.`.
Yama protokolü: sürüm artır (js/version.js + sw.js birlikte) → npm test → push → canlı sw.js doğrula. Geri dönüş: `v1.0` ve `v1.1-pilot` etiketleri.
