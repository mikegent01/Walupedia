// Custom shops end to end, without a browser or Foundry:
// catalogue → stock → link → order code → chat card data → coins and items.
//   node tools/tests/test-custom-shops.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as core from '../../Reputation-Matrix2/app/pages/shop/market-core.js';
import * as orders from '../../Reputation-Matrix2/Foundry/mass_import/scripts/market-orders.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL(`../../Reputation-Matrix2/${p}`, import.meta.url), 'utf8'));
const staples = read('data/custom-shops/staples.json');
const catalog = core.buildCatalog(staples, read('data/commerce/shop-index.json'));
const test = async (name, fn) => { await fn(); console.log(`ok   ${name}`); };

await test('every icon exists in Foundry\'s own set; staples are well formed', () => {
  const lib = new Set(fs.readFileSync(new URL('../../Reputation-Matrix2/tools/item sheet examples/image paths.txt', import.meta.url), 'utf8').split(/\r?\n/).map((l) => l.trim().replace(/\\/g, '/')));
  for (const img of [...core.allIcons(), ...staples.items.map((s) => s.img)]) assert(lib.has(img), img);
  const tags = new Set(core.THEMES.map((t) => t.tag));
  for (const s of staples.items) {
    assert(core.KINDS.includes(s.kind) && Number.isInteger(s.cp) && s.cp > 0 && s.desc, s.id);
    assert(s.tags.some((t) => tags.has(t)), `${s.id}: no shop theme sells it`);
  }
  assert.equal(new Set(staples.items.map((s) => s.id)).size, staples.items.length);
});

const fruit = core.chooseStock(catalog, { text: 'Midlands Fruit Market', place: 'Midlands', count: 30, maxCp: 50000 });
await test('Midlands Fruit Market stocks fruit from its name alone', () => {
  assert.equal(fruit.length, 30);
  const re = /fruit|apple|pear|banana|orange|lemon|lime|peach|apricot|plum|cherr|berr|grape|melon|mango|coconut|fig|pomegranate|jam|nuts|basket/i;
  const odd = fruit.filter((x) => !re.test(x.name));
  assert.deepEqual(odd.map((x) => x.name), []);
  assert(fruit.filter((x) => x.staple).length >= 20);
});

await test('every theme fills a stall; unknown names fall back to general goods', () => {
  for (const t of core.THEMES) assert(core.chooseStock(catalog, { tags: [t.tag], count: 12, maxCp: 1e9 }).length >= 6, t.tag);
  assert(core.chooseStock(catalog, { text: 'Zzyzx', count: 10 }).length > 5);
  assert(core.chooseStock(catalog, { text: 'Smithy', count: 30, warehouse: false }).every((x) => x.staple));
});

const shop = { name: 'Midlands Fruit Market', place: 'Midlands', keeper: 'Old Bram', tagline: 'Fresh & "cheap" 🍎', color: 2, lines: fruit.map((x) => core.stockLine(x, 1.5)) };
shop.lines[0].max = 3;
shop.lines[1] = core.customLine({ name: 'Moon <b>Melon</b>', emoji: '🍈', cp: 1234, kind: 'food', desc: 'Glows.' });
await test('a shop survives its link, and the link fits a Discord message', async () => {
  const code = await core.encodeShop(shop);
  const back = await core.decodeShop(`#${code}`, async () => catalog);
  assert.deepEqual(back.lines.map((l) => [l.name, l.cp, l.max, l.desc]), shop.lines.map((l) => [l.name, l.cp, l.max, l.desc]));
  assert.equal(back.tagline, shop.tagline); assert.equal(back.missing, 0);
  assert(code.length < 1800, `${code.length} characters`);
  await assert.rejects(core.decodeShop(code.slice(0, 60), async () => catalog));
});

await test('LM Studio answers are parsed, checked, and refused when useless', () => {
  const got = core.readAi('Sure!\n{"tagline":"T","keeper":"K","pick":["s:pear","s:nope"],"new":[{"name":"Star Plum","price_cp":9,"kind":"weird"}]}', catalog, { markup: 2 });
  assert.deepEqual(got.lines.map((l) => [l.name, l.cp, l.kind]), [['Ripe Pear', 4, 'food'], ['Star Plum', 18, 'loot']]);
  assert.throws(() => core.readAi('no', catalog)); assert.throws(() => core.readAi('{"pick":[]}', catalog));
});

/* ---- a small fake Foundry */
const store = new Map(); const hooks = {}; const posted = []; const errors = [];
globalThis.game = { release: { generation: 14 }, user: { isGM: true }, actors: [], settings: { register: (m, k, o) => store.set(k, o.default), get: (m, k) => store.get(k), set: async (m, k, v) => store.set(k, v) } };
globalThis.Hooks = { on: (n, f) => { hooks[n] = f; } };
globalThis.ChatMessage = { getSpeaker: () => ({ actor: 'a1' }), create: async (d) => posted.push(d) };
globalThis.ui = { notifications: { error: (m) => errors.push(m) } };
const actor = (currency, fail = false) => ({
  id: 'a1', name: 'Archie', type: 'character', system: { currency }, items: [],
  async createEmbeddedDocuments(t, rows) { if (fail) throw new Error('refused'); for (const r of rows) this.items.push({ ...structuredClone(r), id: `i${this.items.length}` }); },
  async updateEmbeddedDocuments(t, rows) { for (const r of rows) this.items.find((i) => i.id === r._id).system.quantity = r['system.quantity']; },
  async update(d) { this.system.currency = d['system.currency']; },
});
const makeCode = (id, qty = 2) => core.encodeOrder({ id, shop, buyer: 'Archie', entries: [{ line: shop.lines[0], qty }, { line: shop.lines[1], qty: 1 }] });
const worth = (c) => (c.cp || 0) + (c.sp || 0) * 10 + (c.ep || 0) * 50 + (c.gp || 0) * 100 + (c.pp || 0) * 1000;

await test('a code pasted into chat becomes an escaped card, not raw text', async () => {
  orders.register();
  assert.equal(hooks.chatMessage(null, 'hello'), true);
  assert.equal(hooks.chatMessage(null, `<p>my order ${await makeCode('aa11')}</p>`), false);
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(posted.length, 1);
  assert(posted[0].content.includes('Moon &lt;b&gt;Melon') && !posted[0].content.includes('<b>Melon'));
  assert.equal(hooks.chatMessage(null, 'WMARKET1.abc'), false);
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(errors.length, 1);
});

await test('delivery charges exactly, stacks repeats, and never delivers a code twice', async () => {
  const a = actor({ pp: 1, gp: 10, sp: 3, cp: 4 });
  const before = worth(a.system.currency);
  const one = await orders.readOrder(await makeCode('bb22'));
  const paid = await orders.deliver(one, a);
  assert.equal(paid, shop.lines[0].cp * 2 + 1234);
  assert.equal(worth(a.system.currency), before - paid);
  assert.equal(a.items.length, 2);
  await assert.rejects(orders.deliver(one, a), /already delivered/);
  const poor = actor({ gp: 1 });
  await assert.rejects(orders.deliver(await orders.readOrder(await makeCode('cc33')), poor), /cannot afford/);
  assert.equal(poor.items.length, 0);
  await orders.deliver(await orders.readOrder(await makeCode('cc33', 3)), a, { free: true });
  assert.equal(a.items.length, 2); assert.equal(a.items[0].system.quantity, 5);
});

await test('a refused item costs nothing and the code can be used again', async () => {
  const broken = actor({ gp: 100 }, true);
  const order = await orders.readOrder(await makeCode('dd44'));
  await assert.rejects(orders.deliver(order, broken), /refused/);
  assert.equal(broken.system.currency.gp, 100);
  await orders.deliver(order, actor({ gp: 100 }));
});

await test('payment balances for many purses', () => {
  for (let i = 0; i < 3000; i++) {
    const r = (n) => Math.floor(Math.random() * n);
    const purse = { cp: r(30), sp: r(30), ep: r(5), gp: r(20), pp: r(4) }, cost = 1 + r(5000);
    const left = orders.pay(purse, cost);
    if (worth(purse) < cost) assert.equal(left, null);
    else { assert.equal(worth(left), worth(purse) - cost); assert(Object.values(left).every((v) => v >= 0)); }
  }
});

await test('tampered orders are clamped', () => {
  const o = orders.checkOrder({ id: 'x1', lines: [{ name: 'X', qty: -5, cp: -100, kind: '__proto__', img: 'https://evil.test/a.webp' }] });
  assert.deepEqual([o.lines[0].qty, o.lines[0].cp, o.lines[0].kind, o.lines[0].img], [1, 0, 'loot', 'icons/svg/item-bag.svg']);
});
console.log('custom shops: all passed');
