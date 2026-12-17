// Özellik bayrakları. v1'de hepsi açık/serbest; ileride Pro kilidi buradan yönetilir.
export const FLAGS = {
  tier: 'free',            // 'free' | 'pro'
  voice: true,             // Adım 2
  cutting: true,           // Adım 3
  quotes: true,            // Adım 4
  remnants: false,         // artık havuzu (v2)
  cloudSync: false,
};
export const isPro = () => FLAGS.tier === 'pro';
export const enabled = name => !!FLAGS[name];
