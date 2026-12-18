// Katalog (standart) birim ağırlıkları, çelik için kg/m. Başka malzemede yoğunluk oranıyla ölçeklenir.
// Köşebent: EN 10056-1 (kök/uç yarıçapları dahil). Eşleşme yoksa motor sade geometri formülüne düşer.
// Anahtar "uzun x kısa x kalınlık" (mm). Eşit kenarlılarda a=b.
export const ANGLE_CATALOG = {
  // eşit kenarlı
  '20x20x3': 0.882, '20x20x4': 1.15, '25x25x3': 1.12, '25x25x4': 1.45, '30x30x3': 1.36, '30x30x4': 1.78,
  '35x35x4': 2.09, '40x40x3': 1.83, '40x40x4': 2.42, '40x40x5': 2.97, '45x45x4': 2.74, '45x45x5': 3.38,
  '50x50x4': 3.06, '50x50x5': 3.77, '50x50x6': 4.47, '60x60x5': 4.57, '60x60x6': 5.42, '60x60x8': 7.09,
  '65x65x6': 5.91, '65x65x7': 6.83, '65x65x8': 7.73, '70x70x6': 6.38, '70x70x7': 7.38, '70x70x8': 8.37,
  '75x75x6': 6.85, '75x75x7': 7.93, '75x75x8': 8.99, '80x80x6': 7.34, '80x80x8': 9.63, '80x80x10': 11.9,
  '90x90x7': 9.61, '90x90x8': 10.9, '90x90x9': 12.2, '90x90x10': 13.4, '100x100x8': 12.2, '100x100x10': 15.0,
  '100x100x12': 17.8, '120x120x10': 18.2, '120x120x12': 21.6, '130x130x12': 23.6, '150x150x10': 23.0,
  '150x150x12': 27.3, '150x150x15': 33.8, '200x200x16': 48.5, '200x200x18': 54.2, '200x200x20': 59.9, '200x200x24': 71.1,
  // eşit olmayan kenarlı
  '30x20x3': 1.12, '30x20x4': 1.46, '40x20x4': 1.77, '45x30x4': 2.25, '60x40x5': 3.76, '60x40x6': 4.46,
  '65x50x5': 4.35, '75x50x6': 5.65, '80x40x6': 5.41, '80x60x7': 7.36, '100x50x6': 6.84, '100x65x8': 9.94,
  '100x75x8': 10.6, '120x80x8': 12.2, '150x75x9': 15.4, '150x100x10': 19.0,
};

const r = v => Math.round(v * 100) / 100;
const num = v => (typeof v === 'number' ? v : Number(v));

/** a, b, t (mm). Kenar sırası önemsiz. Katalogda varsa kg/m (çelik), yoksa null. */
export function angleCatalogKgPerM(a, b, t) {
  a = num(a); b = num(b); t = num(t);
  if (!(a > 0 && b > 0 && t > 0)) return null;
  const hi = Math.max(a, b), lo = Math.min(a, b);
  // 0,01 mm toleransı: cm/m birim dönüşümlerindeki kayan nokta artığını yutar, 40,5 gibi gerçek ölçüleri yakalamaz
  if (Math.abs(hi - Math.round(hi)) > 0.01 || Math.abs(lo - Math.round(lo)) > 0.01 || Math.abs(t - Math.round(t)) > 0.01) return null;
  const v = ANGLE_CATALOG[`${r(Math.round(hi))}x${r(Math.round(lo))}x${r(Math.round(t))}`];
  return v == null ? null : v;
}
