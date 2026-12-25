import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { get length() { return mem.size; }, key: i => [...mem.keys()][i], getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
const put = (k, v) => mem.set('procalc.' + k, JSON.stringify(v));
put('form', { profile: 'box', len: '6.125', price: '1250', dims: { a: '40', t: '2.5' } });
put('quote', { no: '1.234', notes: '1.234', items: [{ label: '1.234', qty: '3', unitCost: '782.15' }], labor: '1.500' });
const { load, exportAll, importAll } = await import('../js/store.js');

test('v17 kaydı açılışta bir kez geçer: "6.125" değeri 6,125 kalır, metin alanları değişmez', () => {
  assert.deepEqual(load('form'), { profile: 'box', len: '6,125', price: '1250', dims: { a: '40', t: '2.5' } });
  const q = load('quote'); assert.equal(q.labor, '1,500'); assert.equal(q.items[0].unitCost, '782.15');
  assert.equal(q.no, '1.234'); assert.equal(q.notes, '1.234'); assert.equal(q.items[0].label, '1.234');
  assert.equal(load('numv'), 2);
});

test('eski yedek içe alınırken geçer, v18 yedeği aynen kalır', () => {
  importAll(JSON.stringify({ app: 'procalc', v: 1, data: { form: { len: '1.234' } } })); assert.equal(load('form').len, '1,234');
  importAll(JSON.stringify({ app: 'procalc', v: 1, data: { numv: 2, form: { len: '1.234' } } })); assert.equal(load('form').len, '1.234');
  assert.equal(JSON.parse(exportAll()).data.numv, 2);
});
