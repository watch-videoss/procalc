import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVoice, normalize } from '../js/voice-parse.js';

const one = s => { const r = parseVoice(s); assert.equal(r.items.length, 1, `${s} → ${r.items.length} kalem`); return r.items[0]; };
const eq = (it, exp) => {
  for (const [k, v] of Object.entries(exp)) {
    if (k === 'dims') assert.deepEqual(it.dims, v, JSON.stringify(it.dims));
    else assert.equal(it[k], v, `${k}: ${it[k]} != ${v}`);
  }
};

test('sayı sözcükleri', () => {
  assert.equal(normalize('yüz elli'), '150');
  assert.equal(normalize('iki buçuk metre'), '2.5 metre');
  assert.equal(normalize('on iki adet'), '12 adet');
  assert.equal(normalize('bin iki yüz'), '1200');
  assert.equal(normalize('yarım metre'), '0.5 metre');
});

test('1 kutu profil klasik', () => eq(one("40'a 40'a 3 kutu profil 6 metre 12 adet"), { profile: 'box', dims: { a: 40, b: 40, t: 3 }, lenMm: 6000, qty: 12, mat: 'steel' }));
test('2 yazıyla söylenen', () => eq(one('kırk a kırk a üç kutu profil altı metre on iki adet'), { profile: 'box', dims: { a: 40, b: 40, t: 3 }, lenMm: 6000, qty: 12 }));
test('3 boru, boy eksik', () => { const it = one("100'lük boru 2 milim"); eq(it, { profile: 'rtube', dims: { d: 100, t: 2 } }); assert.deepEqual(it.missing, ['len']); });
test('4 yuvarlak', () => eq(one('20 milim yuvarlak 3 metre 5 adet'), { profile: 'round', dims: { d: 20 }, lenMm: 3000, qty: 5 }));
test('5 paslanmaz sac', () => eq(one("1000'e 2000 2 milim sac 4 adet paslanmaz"), { profile: 'sheet', dims: { w: 1000, l: 2000, t: 2 }, qty: 4, mat: 'ss304' }));
test('6 IPE', () => eq(one('ipe 200 6 metre 3 adet'), { profile: 'ipe', dims: { size: 200 }, lenMm: 6000, qty: 3 }));
test('7 HEA 12 m', () => eq(one('hea 240 12 metre'), { profile: 'hea', dims: { size: 240 }, lenMm: 12000, qty: 1, qtyDefault: true }));
test('8 40x40x3 kısa yazım', () => eq(one('40x40x3 kutu 6 m'), { profile: 'box', dims: { a: 40, b: 40, t: 3 }, lenMm: 6000 }));
test('9 ve ile iki kalem', () => {
  const r = parseVoice('30 a 30 a 2 kutu profil 6 metre 10 adet ve 50 milim boru 2 milim 6 metre 4 adet');
  assert.equal(r.items.length, 2);
  eq(r.items[0], { profile: 'box', dims: { a: 30, b: 30, t: 2 }, qty: 10 });
  eq(r.items[1], { profile: 'rtube', dims: { d: 50, t: 2 }, lenMm: 6000, qty: 4 });
});
test('10 bağlaçsız peş peşe (adet ayracı)', () => {
  const r = parseVoice('40 40 3 kutu profil 6 metre 12 adet 20 milim yuvarlak 3 metre 5 adet');
  assert.equal(r.items.length, 2);
  eq(r.items[1], { profile: 'round', dims: { d: 20 }, lenMm: 3000, qty: 5 });
});
test('11 lama ve buçuklu boy', () => eq(one('iki buçuk metre 40 lama 5 milim 3 adet'), { profile: 'flat', dims: { a: 40, t: 5 }, lenMm: 2500, qty: 3 }));
test('12 alüminyum sac metre cinsinden', () => eq(one('alüminyum sac 1 metre 2 metre 3 milim'), { profile: 'sheet', dims: { w: 1000, l: 2000, t: 3 }, mat: 'alu' }));
test('13 pirinç yuvarlak, adet varsayılan', () => eq(one('pirinç yuvarlak 16 milim 2 metre'), { profile: 'round', dims: { d: 16 }, lenMm: 2000, mat: 'brass', qty: 1, qtyDefault: true }));
test('14 paslanmaz 316 boru', () => eq(one('paslanmaz 316 boru 40 milim 2 milim 3 metre 6 adet'), { profile: 'rtube', dims: { d: 40, t: 2 }, mat: 'ss316', lenMm: 3000, qty: 6 }));
test('15 eksik kalınlık işaretlenir', () => { const it = one('kutu profil 40 40 6 metre'); assert.deepEqual(it.missing, ['t']); assert.ok(it.confidence < 1); });
test('16 boy etiketi', () => eq(one('çelik lama 50 5 boy 3000 3 adet'), { profile: 'flat', dims: { a: 50, t: 5 }, lenMm: 3000, qty: 3 }));
test('17 kalınlık etiketi', () => eq(one("kalınlığı 3 milim 1500'e 3000 sac"), { profile: 'sheet', dims: { w: 1500, l: 3000, t: 3 } }));
test('18 yarım metre kare', () => eq(one('yarım metre 20 kare 4 adet'), { profile: 'square', dims: { a: 20 }, lenMm: 500, qty: 4 }));
test('19 delikli sac yüzde', () => eq(one('delikli sac 1000 2000 2 milim yüzde 30'), { profile: 'perf', dims: { w: 1000, l: 2000, t: 2, open: 30 } }));
test('20 hasır', () => eq(one('hasır 2 metre 5 metre 5 milim 150'), { profile: 'mesh', dims: { w: 2000, l: 5000, d: 5, p: 150 } }));
test('21 ipe ebadı yakına oturur', () => { const it = one('ipe 205 6 metre'); assert.equal(it.snapped, true); assert.ok(it.confidence < 1); });
test('22 anlamsız cümle kalem üretmez', () => assert.equal(parseVoice('merhaba nasılsın').items.length, 0));
test('23 İngilizce', () => eq(one('40x40x3 box 6 m 10 pcs stainless'), { profile: 'box', dims: { a: 40, b: 40, t: 3 }, lenMm: 6000, qty: 10, mat: 'ss304' }));
test('24 santim', () => eq(one('20 kare 50 santim boy'), { profile: 'square', dims: { a: 20 } }));

test('rakam + buçuk: 2 buçuk mm ve 6 buçuk metre', () => {
  eq(one('40x40x2 buçuk kutu 6 metre 10 adet'), { profile: 'box', dims: { a: 40, b: 40, t: 2.5 }, lenMm: 6000, qty: 10 });
  eq(one('40x40x3 kutu 6 buçuk metre 10 adet'), { dims: { a: 40, b: 40, t: 3 }, lenMm: 6500, qty: 10 });
  eq(one("40'a 40'a 2 buçukluk kutu 6 metre 4 adet"), { dims: { a: 40, b: 40, t: 2.5 }, lenMm: 6000, qty: 4 });
  eq(one('40x40x3 kutu altı buçuk metre 10 adet'), { lenMm: 6500 });
});

test('yazıyla ekli sayılar rakamla söylenenle aynı sonucu verir', () => {
  for (const [w, d] of [
    ['kırka kırka üç kutu profil, altı buçuk metre, on adet', "40'a 40'a 3 kutu profil 6,5 metre 10 adet"],
    ['kırka kırka iki buçuk kutu altı metre on iki adet', "40'a 40'a 2,5 kutu 6 metre 12 adet"],
    ['yüz yirmiye seksene dört kutu profil on iki metre yirmi beş adet', "120'ye 80'e 4 kutu profil 12 metre 25 adet"],
    ['yüzyirmiye seksene dört kutu profil oniki metre yirmibeş adet', "120'ye 80'e 4 kutu profil 12 metre 25 adet"],
    ['elliye elliye beş köşebent altı metre üç adet', "50'ye 50'ye 5 köşebent 6 metre 3 adet"],
    ["kırk'a yirmi'ye iki kutu altı metre bir adet", "40'a 20'ye 2 kutu 6 metre 1 adet"],
    ['kırka, kırka, üç kutu, altı metre, beş adet.', "40'a 40'a 3 kutu 6 metre 5 adet"],
    ['yüzlük boru iki milim altı metre dört adet', "100'lük boru 2 milim 6 metre 4 adet"],
    ['yüz ellilik boru dört milim altı metre iki adet', "150'lik boru 4 milim 6 metre 2 adet"],
    ['bine iki bine iki milim paslanmaz sac dört adet', "1000'e 2000 2 milim paslanmaz sac 4 adet"],
    ['bin iki yüz elliye iki bin beş yüze üç milim sac iki adet', "1250'ye 2500 3 milim sac 2 adet"],
    ['altmışa altıya lama altı metre sekiz adet', "60'a 6'ya lama 6 metre 8 adet"],
  ]) {
    const a = one(w), b = one(d);
    for (const k of ['profile', 'mat', 'lenMm', 'qty', 'extra']) assert.equal(a[k], b[k], `${w}: ${k} ${a[k]} != ${b[k]}`);
    assert.deepEqual(a.dims, b.dims, w); assert.deepEqual(a.missing, [], w);
  }
});

test('0-9999 arası sayılar yazıyla, yönelme ekiyle ve bitişik doğru okunur', () => {
  const O = ['', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'], T = ['', 'on', 'yirmi', 'otuz', 'kırk', 'elli', 'altmış', 'yetmiş', 'seksen', 'doksan'];
  const D = { bir: 'bire', iki: 'ikiye', üç: 'üçe', dört: 'dörde', beş: 'beşe', altı: 'altıya', yedi: 'yediye', sekiz: 'sekize', dokuz: 'dokuza', on: 'ona', yirmi: 'yirmiye', otuz: 'otuza', kırk: 'kırka', elli: 'elliye', altmış: 'altmışa', yetmiş: 'yetmişe', seksen: 'seksene', doksan: 'doksana', yüz: 'yüze', bin: 'bine' };
  const h = (d, w) => (d ? [...(d > 1 ? [O[d]] : []), w] : []);
  for (let n = 1; n < 10000; n++) {
    const w = [...h(Math.floor(n / 1000), 'bin'), ...h(Math.floor(n / 100) % 10, 'yüz'), T[Math.floor(n / 10) % 10], O[n % 10]].filter(Boolean);
    const da = [...w.slice(0, -1), D[w.at(-1)]];
    assert.equal(normalize(w.join(' ')), String(n)); assert.equal(normalize(w.join('')), String(n), w.join(''));
    assert.equal(normalize(`${da.join(' ')} üç`), `${n} 3`); assert.equal(normalize(`${da.join('')} üç`), `${n} 3`);
  }
});

test('belirsiz söyleyiş tahmin edilmez, eksik sayılır (kırka kırk üç = 40, 43)', () => {
  eq(one('kırka kırk üç kutu altı metre bir adet'), { dims: { a: 40, b: 43 } });
  assert.deepEqual(one('kırka kırk üç kutu altı metre bir adet').missing, ['t']);
  assert.deepEqual(one('bine iki bin iki milim sac dört adet').missing, ['t']);
});

test('sayıya benzeyen sözcükler bozulmaz', () => {
  for (const s of ['birlikte', 'one', 'onay', 'binek', 'altında', 'kırkım', 'yüzey', 'ondan']) assert.equal(normalize(s), s);
});
