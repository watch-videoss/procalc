// Güncel kuru internetten çeker (yalnız kur sorgusu gider; kullanıcı verisi gönderilmez).
// Kaynak: open.er-api.com (CORS açık, anahtar gerektirmez). Piyasa orta kuru; TCMB satışa çok yakındır.
export const RATES_URL = 'https://open.er-api.com/v6/latest/TRY';

const r2 = v => Math.round(v * 100) / 100;

/** API cevabından { USD, EUR } (1 birim = kaç TL) çıkarır; bozuk/şüpheli veride hata atar. */
export function parseRates(data) {
  if (!data || data.result !== 'success' || !data.rates) throw new Error('bad_response');
  const out = {};
  for (const c of ['USD', 'EUR']) {
    const per = Number(data.rates[c]);               // 1 TL = per birim
    if (!(per > 0) || !isFinite(per)) throw new Error('bad_rate');
    out[c] = r2(1 / per);
    if (out[c] < 1 || out[c] > 1000) throw new Error('bad_rate');
  }
  return out;
}

export async function fetchRates(fetchImpl = fetch, signal) {
  const res = await fetchImpl(RATES_URL, { cache: 'no-store', signal });
  if (!res.ok) throw new Error('http_' + res.status);
  return parseRates(await res.json());
}
