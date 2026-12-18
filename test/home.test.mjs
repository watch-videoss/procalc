import test from 'node:test';
import assert from 'node:assert/strict';
import { PROFILES } from '../js/data.js';
import { CATEGORIES, ORDER, catOf, pushRecent, toggleFav, validFavs, validRecents, icon, homeView, catView, stripView } from '../js/home.js';

test('her profil tam bir kategoride; kategoriler tüm profilleri kapsar', () => {
  const all = CATEGORIES.flatMap(c => c.ids);
  assert.equal(new Set(all).size, all.length, 'tekrar eden profil var');
  assert.deepEqual([...all].sort(), PROFILES.map(p => p.id).sort());
  for (const p of PROFILES) assert.ok(catOf(p.id), p.id);
  assert.equal(ORDER.length, PROFILES.length);
});

test('her profil için SVG kesit simgesi üretilir (boş değil)', () => {
  for (const p of PROFILES) { const h = icon(p.id); assert.match(h, /<svg[^>]*viewBox="0 0 100 100"/); assert.ok(/<(path|polygon|circle|rect)/.test(h), p.id + ' simgesi boş'); }
});

test('pushRecent: başa ekler, tekrarı birleştirir, sınırı uygular', () => {
  const f = (a, q = '1') => ({ profile: 'box', mat: 'steel', dimUnit: 'mm', lenUnit: 'm', len: '6', qty: q, dims: { a, b: '40', t: '3' }, price: '99' });
  let l = [];
  l = pushRecent(l, f('40')); l = pushRecent(l, f('50')); l = pushRecent(l, f('40'));
  assert.equal(l.length, 2); assert.equal(l[0].dims.a, '40'); assert.equal(l[1].dims.a, '50');
  assert.equal(l[0].price, undefined, 'fiyat son kullanılanlara yazılmaz');
  for (let i = 0; i < 12; i++) l = pushRecent(l, f(String(60 + i)));
  assert.equal(l.length, 6);
  const src = f('40'); const e = pushRecent([], src)[0]; src.dims.a = '999'; assert.equal(e.dims.a, '40', 'kopya olmalı');
});

test('toggleFav ve temizleme', () => {
  assert.deepEqual(toggleFav([], 'box'), ['box']);
  assert.deepEqual(toggleFav(['box', 'ipe'], 'box'), ['ipe']);
  assert.deepEqual(validFavs(['box', 'yok']), ['box']);
  assert.deepEqual(validRecents([{ profile: 'box', dims: {} }, { profile: 'yok', dims: {} }, null]).length, 1);
});

test('görünümler: ana ekran 4 kart + sesli giriş, kategori ekranı tüm şekiller, şerit 17 profil', () => {
  const h = homeView({ favs: ['box'], recents: [{ profile: 'box', mat: 'steel', dims: {} }], recentLabel: () => '40×40×3' });
  assert.equal((h.match(/data-cat=/g) || []).length, CATEGORIES.length);
  assert.match(h, /data-act="voice"/); assert.match(h, /data-recent="0"/); assert.match(h, /data-pick="box"/);
  assert.equal((catView('pipebar', ['round']).match(/data-pick=/g) || []).length, 4);
  assert.match(catView('pipebar', ['round']), /star on" data-fav="round"/);
  const s = stripView('ipe');
  assert.equal((s.match(/data-pick=/g) || []).length, PROFILES.length);
  assert.equal((s.match(/class="sc on"/g) || []).length, 1); assert.match(s, /class="sc on" data-pick="ipe"/);
});

test('kullanıcı metni kaçırılır (XSS)', () => {
  const h = homeView({ favs: [], recents: [{ profile: 'box', mat: 'steel', dims: {} }], recentLabel: () => '<img src=x onerror=1>' });
  assert.ok(!h.includes('<img src=x'));
});
