// Statik veri: malzemeler, profiller, standart tablolar, para birimleri.
// Yoğunluk g/cm³; standart profil tabloları kg/m (çelik, 7.85 baz).

export const STEEL_D = 7.85;

export const MATERIALS = [
  { id: 'steel',  tr: 'Çelik (S235)',     en: 'Steel (S235)',      d: 7.85 },
  { id: 'galv',   tr: 'Galvaniz sac',     en: 'Galvanized steel',  d: 7.85 },
  { id: 'ss304',  tr: 'Paslanmaz 304',    en: 'Stainless 304',     d: 7.93 },
  { id: 'ss316',  tr: 'Paslanmaz 316',    en: 'Stainless 316',     d: 8.00 },
  { id: 'alu',    tr: 'Alüminyum',        en: 'Aluminium',         d: 2.70 },
  { id: 'copper', tr: 'Bakır',            en: 'Copper',            d: 8.96 },
  { id: 'brass',  tr: 'Pirinç',           en: 'Brass',             d: 8.50 },
  { id: 'bronze', tr: 'Bronz',            en: 'Bronze',            d: 8.80 },
  { id: 'cast',   tr: 'Dökme demir',      en: 'Cast iron',         d: 7.20 },
  { id: 'ti',     tr: 'Titanyum',         en: 'Titanium',          d: 4.51 },
];

export const CURRENCIES = ['TRY', 'USD', 'EUR'];
// TCMB döviz satış kuru, 17.12.2026. Kullanıcı Ayarlar'dan günceller; eski yer tutucu (40/46) açılışta bununla değişir.
export const DEFAULT_RATES = { TRY: 1, USD: 51.31, EUR: 54.86 };
export const RATES_DATE = '2026-12-17';
export const OLD_PLACEHOLDER_RATES = { USD: 40, EUR: 46 };

const f = (k, tr, en, def, pct = false) => ({ k, tr, en, def, pct });

// kind: lin (boy ile çarpılan kesit), std (standart tablo), plate (sac), mesh (hasır)
export const PROFILES = [
  { id: 'box',     kind: 'lin',   tr: 'Kutu profil',        en: 'Box section',
    fields: [f('a','Genişlik (a)','Width (a)',40), f('b','Yükseklik (b)','Height (b)',40), f('t','Et kalınlığı (t)','Wall (t)',3)] },
  { id: 'rtube',   kind: 'lin',   tr: 'Boru',               en: 'Round tube',
    fields: [f('d','Dış çap (D)','Outer dia. (D)',50), f('t','Et kalınlığı (t)','Wall (t)',2)] },
  { id: 'round',   kind: 'lin',   tr: 'Yuvarlak çubuk',     en: 'Round bar',
    fields: [f('d','Çap (D)','Diameter (D)',20)] },
  { id: 'square',  kind: 'lin',   tr: 'Kare çubuk',         en: 'Square bar',
    fields: [f('a','Kenar (a)','Side (a)',20)] },
  { id: 'rect',    kind: 'lin',   tr: 'Dikdörtgen çubuk',   en: 'Rectangular bar',
    fields: [f('a','Genişlik (a)','Width (a)',40), f('b','Kalınlık (b)','Thickness (b)',10)] },
  { id: 'flat',    kind: 'lin',   tr: 'Lama',               en: 'Flat bar',
    fields: [f('a','Genişlik (a)','Width (a)',40), f('t','Kalınlık (t)','Thickness (t)',5)] },
  { id: 'hex',     kind: 'lin',   tr: 'Altıgen çubuk',      en: 'Hex bar',
    fields: [f('a','Alın ölçüsü (s)','Across flats (s)',22)] },
  { id: 'angle',   kind: 'lin',   tr: 'Köşebent (L)',       en: 'Angle (L)',
    fields: [f('a','Kol a','Leg a',40), f('b','Kol b','Leg b',40), f('t','Kalınlık (t)','Thickness (t)',4)] },
  { id: 'channel', kind: 'lin',   tr: 'U profil (basit)',   en: 'Channel (simple)',
    fields: [f('h','Yükseklik (h)','Height (h)',100), f('b','Genişlik (b)','Width (b)',50), f('t','Kalınlık (t)','Thickness (t)',5)] },
  { id: 'tee',     kind: 'lin',   tr: 'T profil',           en: 'Tee',
    fields: [f('b','Genişlik (b)','Width (b)',40), f('h','Yükseklik (h)','Height (h)',40), f('t','Kalınlık (t)','Thickness (t)',5)] },
  { id: 'ipe',     kind: 'std',   std: 'ipe', tr: 'IPE',   en: 'IPE',  fields: [] },
  { id: 'hea',     kind: 'std',   std: 'hea', tr: 'HEA',   en: 'HEA',  fields: [] },
  { id: 'heb',     kind: 'std',   std: 'heb', tr: 'HEB',   en: 'HEB',  fields: [] },
  { id: 'npu',     kind: 'std',   std: 'npu', tr: 'NPU (UPN)', en: 'UPN',  fields: [] },
  { id: 'sheet',   kind: 'plate', tr: 'Sac / plaka',        en: 'Sheet / plate',
    fields: [f('w','En','Width',1000), f('l','Boy','Length',2000), f('t','Kalınlık (t)','Thickness (t)',2)] },
  { id: 'perf',    kind: 'plate', tr: 'Delikli sac',        en: 'Perforated sheet',
    fields: [f('w','En','Width',1000), f('l','Boy','Length',2000), f('t','Kalınlık (t)','Thickness (t)',2), f('open','Açıklık oranı (%)','Open area (%)',40,true)] },
  { id: 'mesh',    kind: 'mesh',  tr: 'Hasır / file',       en: 'Wire mesh',
    fields: [f('w','En','Width',2000), f('l','Boy','Length',5000), f('d','Tel çapı','Wire dia.',5), f('p','Göz aralığı','Pitch',150)] },
];

// kg/m (çelik). ratio: genişlik/yükseklik (önizleme için yaklaşık)
export const STD = {
  ipe: { ratio: 0.5, sizes: { 80:6.0,100:8.1,120:10.4,140:12.9,160:15.8,180:18.8,200:22.4,220:26.2,240:30.7,270:36.1,300:42.2,330:49.1,360:57.1,400:66.3,450:77.6,500:90.7,550:106,600:122 } },
  hea: { ratio: 1.0, sizes: { 100:16.7,120:19.9,140:24.7,160:30.4,180:35.5,200:42.3,220:50.5,240:60.3,260:68.2,280:76.4,300:88.3,320:97.6,340:105,360:112,400:125,450:140,500:155,550:166,600:178,650:190,700:204,800:224,900:252,1000:272 } },
  heb: { ratio: 1.0, sizes: { 100:20.4,120:26.7,140:33.7,160:42.6,180:51.2,200:61.3,220:71.5,240:83.2,260:93,280:103,300:117,320:127,340:134,360:142,400:155,450:171,500:187,550:199,600:212,650:225,700:241,800:262,900:291,1000:314 } },
  npu: { ratio: 0.4, sizes: { 30:4.27,40:4.87,50:5.59,60:6.46,65:7.09,80:8.64,100:10.6,120:13.4,140:16.0,160:18.8,180:22.0,200:25.3,220:29.4,240:33.2,260:37.9,280:41.8,300:46.2,320:59.5,350:60.6,380:63.1,400:71.8 } },
};

export const STD_DEFAULT = { ipe: 200, hea: 200, heb: 200, npu: 100 };
