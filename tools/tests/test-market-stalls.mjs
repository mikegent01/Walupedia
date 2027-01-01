#!/usr/bin/env node
/** Market stalls in the Foundry module, against a fake Foundry and a fake Item Piles. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const MOD = path.join(ROOT, 'Reputation-Matrix2/Foundry/mass_import');
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` ${extra}`}`); };
const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const m = await import(pathToFileURL(path.join(MOD, 'scripts/market-stalls.js')).href);
const cash = await import(pathToFileURL(path.join(MOD, 'scripts/market-money.js')).href);
const w = await import(pathToFileURL(path.join(MOD, 'scripts/market-windows.js')).href);
const core = await import(pathToFileURL(path.join(MOD, 'scripts/market-core.js')).href);
const json = (f) => JSON.parse(fs.readFileSync(path.join(MOD, 'data', f), 'utf8'));
const catalog = m.catalogFrom(json('market-goods.json'));
const coins = json('market-coins.json');
const ducat = coins.find((c) => c.id === 'midland_ducat');

/* rolling */
for (const { tag } of core.THEMES) {
  const s = m.rollStall(catalog, { tag, count: 60, maxCp: 500000, rng: seeded(5) });
  check(`${tag}: asked for 60 goods, got 60, none twice`, s.lines.length === 60 && new Set(s.lines.map((l) => l.item.ref)).size === 60, s.lines.length);
}
check('no upper limit on goods', m.rollStall(catalog, { tag: 'smith', count: 400, maxCp: 1e9, rng: seeded(1) }).lines.length === 400);
const many = Array.from({ length: 300 }, (_, i) => m.rollStall(catalog, { rng: seeded(i) }));
check('random stalls stay in range', many.every((s) => s.markup >= 0.8 && s.markup <= 1.5 && s.purse >= 2000 && s.purse <= 30000 && s.lines.length >= 6 && s.lines.length <= 16 && s.lines.every((l) => l.item.cp <= s.maxCp && l.qty >= 1 && Number.isInteger(l.qty))));
check('stalls differ', new Set(many.map((s) => s.name)).size > 100 && new Set(many.map((s) => s.tag)).size === core.THEMES.length);
check('own goods come first: a short fruit stand borrows nothing', m.rollStall(catalog, { tag: 'fruit', count: 10, maxCp: 1e6, rng: seeded(2) }).added === 0);

const kinds = m.rollMarket(catalog, { count: 18, rng: seeded(3) });
check('a market of 18 stalls has all 18 kinds and 18 different keepers', new Set(kinds.map((s) => s.tag)).size === 18 && new Set(kinds.map((s) => s.keeper)).size === 18);
check('only the ticked kinds; 40 stalls is fine', m.rollMarket(catalog, { count: 40, tags: ['fish', 'book'], rng: seeded(3) }).every((s) => ['fish', 'book'].includes(s.tag)));

/* coins and prices */
check('43 extra coins, all worth at least a copper, unique names', coins.length === 43 && coins.every((c) => Number.isInteger(c.cp) && c.cp >= 1) && new Set(coins.map((c) => c.name)).size === 43, coins.length);
const art = new Set(fs.readFileSync(path.join(ROOT, 'Reputation-Matrix2/tools/item sheet examples/image paths.txt'), 'utf8').split(/\r?\n/).map((l) => l.trim().replace(/\\/g, '/')));
check('every coin picture is in Foundry\'s library', coins.every((c) => art.has(c.img)), coins.filter((c) => !art.has(c.img)).map((c) => c.img));
check('a ducat costs 9 sp', JSON.stringify(cash.coinItem(ducat).system.price) === '{"value":9,"denomination":"sp"}');
check('second price: 10 gp at 1.2 = 13 ducats, marked secondary', cash.coinPrice(1000, 1.2, ducat).quantity === 13 && cash.coinPrice(1000, 1.2, ducat).secondary === true);
check('no ducat price on a 2 cp apple, and never a price of zero', cash.coinPrice(2, 1.2, ducat) === null && [45, 50, 90, 91].every((cp) => cash.coinPrice(cp, 1, ducat).quantity >= 1));

/* fake Foundry */
let seq = 0;
const docs = new Map(), folders = [], chat = [], opened = [], notes = [], tokensGone = [];
const setPath = (o, p, v) => { const k = p.split('.'); const last = k.pop(); let at = o; for (const x of k) at = at[x] ??= {}; at[last] = v; };
class FakeActor {
  constructor(d) { Object.assign(this, structuredClone(d), { id: `a${++seq}` }); this.items = this.items.map((i) => ({ ...i, id: `i${++seq}` })); }
  async update(d) { for (const [k, v] of Object.entries(d)) setPath(this, k, v); }
  async createEmbeddedDocuments(_, list) { this.items.push(...list.map((i) => ({ ...structuredClone(i), id: `i${++seq}` }))); }
  async updateEmbeddedDocuments(_, list) { for (const { _id, ...d } of list) for (const [k, v] of Object.entries(d)) setPath(this.items.find((i) => i.id === _id), k, v); }
  async deleteEmbeddedDocuments(_, ids) { this.items = this.items.filter((i) => !ids.includes(i.id)); }
  async getTokenDocument(d) { return { toObject: () => ({ actorId: this.id, ...d }) }; }
}
const mods = new Map([['item-piles', { active: true }]]);
const API = { ITEM_PRICE_ATTRIBUTE: '', CURRENCIES: [], SECONDARY_CURRENCIES: [{ type: 'item', name: 'Favour', data: { uuid: 'x' } }], renderItemPileInterface: (a, o) => { opened.push([a.id, o]); },
  setSecondaryCurrencies: async (l) => { API.SECONDARY_CURRENCIES = l; }, updateItemPile: async (a, d) => Object.assign(a.flags['item-piles'].data, d) };
const scene = { grid: { size: 100 }, tokens: [], async createEmbeddedDocuments(_, l) { this.tokens.push(...l.map((t) => ({ ...t, id: `t${++seq}` }))); }, async deleteEmbeddedDocuments(_, ids) { tokensGone.push(...ids); this.tokens = this.tokens.filter((t) => !ids.includes(t.id)); } };
const actorsView = { get: (id) => docs.get(id), [Symbol.iterator]: () => docs.values() };
globalThis.game = { modules: mods, itempiles: { API }, folders, actors: actorsView, scenes: [scene], user: { isGM: true, character: null }, release: { generation: 14 } };
globalThis.ui = { notifications: { info: (t) => notes.push(t), warn: (t) => notes.push(t), error: (t) => notes.push(t) } };
globalThis.fetch = async (u) => ({ ok: true, json: async () => json(path.basename(new URL(u).pathname)) });
globalThis.Folder = { create: async (d) => { const f = { ...d, id: `f${++seq}`, folder: d.folder ? { id: d.folder } : null, delete: async () => { folders.splice(folders.indexOf(f), 1); } }; folders.push(f); return f; } };
globalThis.Actor = { createDocuments: async (list) => list.map((d) => { const a = new FakeActor(d); docs.set(a.id, a); return a; }), deleteDocuments: async (ids) => ids.forEach((i) => docs.delete(i)) };
globalThis.ChatMessage = { create: async (d) => { chat.push(d); return d; } };

const rolled = [m.rollStall(catalog, { tag: 'fruit', count: 12, maxCp: 10000, purse: 1234, rng: seeded(9) }), m.rollStall(catalog, { tag: 'smith', count: 200, maxCp: 1e7, rng: seeded(4) })];
const plan = { name: 'Test <Market>', place: 'The Docks', stalls: rolled, coin: ducat, changer: true };
const refusal = (p) => p.then(() => '', (e) => e.message);
const refused = await refusal(m.createMarket(plan));
check('without the D&D 5e add-on nothing is made, and the message names it', /Item Piles: D&D 5e/.test(refused) && /Install/.test(refused) && !docs.size && !folders.length, refused);
mods.set('itempilesdnd5e', { active: false });
check('installed but off: says switch it on', /Switch on/.test(m.whyNot()));
API.ITEM_PRICE_ATTRIBUTE = 'system.price'; API.CURRENCIES = [{}];
check('no name, no stalls: refused, nothing made', /name/.test(await refusal(m.createMarket({ ...plan, name: ' ' }))) && /stall/.test(await refusal(m.createMarket({ ...plan, stalls: [] }))) && !folders.length);

const folder = await m.createMarket(plan);
const [fruit, smith] = [...docs.values()];
const pile = fruit.flags['item-piles'].data;
check('a merchant with limited stock and limited money', pile.type === 'merchant' && pile.enabled && pile.infiniteQuantity === false && pile.infiniteCurrencies === false && pile.purchaseOnly === false);
check('the token carries the same settings', JSON.stringify(fruit.prototypeToken.flags['item-piles'].data) === JSON.stringify(pile) && fruit.prototypeToken.actorLink);
check('purse 1234 cp = 12 gp 3 sp 4 cp', fruit.system.currency.gp === 12 && fruit.system.currency.sp === 3 && fruit.system.currency.cp === 4 && m.purseCp(fruit.system.currency) === 1234);
check('every item has a real price, a stock count and an icon', fruit.items.length === 12 && smith.items.length === 200 && [...fruit.items, ...smith.items].every((i) => i.system.price.value > 0 && i.system.quantity >= 1 && i.img));
const dual = fruit.items.filter((i) => i.flags['item-piles']);
check('some goods also cost ducats, cheap ones do not', dual.length > 0 && dual.length < 12, dual.length);
check('Item Piles learned the 43 coins and kept the GM\'s own', API.SECONDARY_CURRENCIES.length === 44 && API.SECONDARY_CURRENCIES[0].name === 'Favour');
check('teaching again changes nothing; a player cannot', await cash.teachItemPiles(coins) === false && (game.user.isGM = false, API.SECONDARY_CURRENCIES.pop(), await cash.teachItemPiles(coins)) === false);
game.user.isGM = true;
check('a name can be used once', /already/.test(await refusal(m.createMarket({ ...plan, name: 'test <market>' }))) && folders.length === 2);
const second = await m.createMarket({ ...plan, name: 'Second', stalls: [rolled[0]] });
check('one Markets folder for both; each knows its own stalls', folders.filter((f) => f.name === 'Markets').length === 1 && m.markets().length === 2 && m.stallsOf(folder.id).length === 2 && m.stallsOf(second.id).length === 1);

/* restock, reroll */
const first = fruit.items[0], ref = fruit.items[1].flags.waluipedia.marketItem, was = fruit.items[2].system.quantity;
const full = first.system.quantity;
first.system.quantity = 0; fruit.items.splice(1, 1); fruit.items[1].system.quantity = was + 5;
fruit.items.push({ id: 'loot', name: 'Old Boot', system: { quantity: 1 }, flags: {} });
fruit.system.currency = { gp: 0, sp: 0, cp: 0 };
const filled = await m.restock(fruit, catalog);
check('restock: sold goods come back, spare stock and bought loot stay, the purse refills', filled === 2 && first.system.quantity === full && fruit.items.some((i) => i.flags.waluipedia?.marketItem === ref) && fruit.items[1].system.quantity === was + 5 && fruit.items.some((i) => i.id === 'loot') && m.purseCp(fruit.system.currency) === 1234, filled);
check('restocking a full stall does nothing', await m.restock(fruit, catalog) === 0);
await m.reroll(fruit, catalog, seeded(77));
check('reroll: new goods, same keeper and market, price setting follows', !fruit.items.some((i) => i.id === 'loot') && fruit.items.length >= 6 && fruit.flags['waluipedia-mass-import'].stall.keeper === rolled[0].keeper && m.stallsOf(folder.id).length === 2 && fruit.flags['item-piles'].data.buyPriceModifier === fruit.flags['waluipedia-mass-import'].stall.markup);

/* visiting */
const buyer = { id: 'pc', isOwner: true };
game.user = { isGM: false, character: buyer };
w.visit(fruit.id);
check('a player shops as their own character', opened.at(-1)[1].inspectingTarget === buyer);
const other = { id: 'pc2', isOwner: true, flags: {} };
globalThis.canvas = { scene, stage: { pivot: { x: 1000, y: 1000 } }, tokens: { controlled: [{ actor: other }] } };
w.visit(fruit.id);
check('a selected token wins', opened.at(-1)[1].inspectingTarget === other);
canvas.tokens.controlled = [{ actor: Object.assign(fruit, { isOwner: true }) }];
game.user = { isGM: true, character: null };
w.visit(fruit.id);
check('a stall never shops at a stall', opened.at(-1)[1].useDefaultCharacter === true);
const before = opened.length; w.visit('gone');
check('a removed stall says so', opened.length === before && /packed up/.test(notes.at(-1)));

/* the money changer */
const hero = new FakeActor({ name: 'Hero', items: [], flags: {}, system: { currency: { pp: 0, gp: 20, ep: 0, sp: 0, cp: 0 } } });
const gold = cash.NATIVE.find((c) => c.id === 'gp'), mora = coins.find((c) => c.id === 'mora');
check('10 ducats cost 10 gold (9.45 rounded up)', cash.quote(ducat, 10, gold) === 10 && await cash.exchange(hero, ducat, 10, gold) === 10 && cash.holds(hero, ducat) === 10 && cash.holds(hero, gold) === 10);
await cash.exchange(hero, mora, 2, ducat);
check('ducats straight to mora, no gold involved', cash.holds(hero, mora) === 2 && cash.holds(hero, ducat) === 10 - cash.quote(mora, 2, ducat) && cash.holds(hero, gold) === 10);
const poor = JSON.stringify(hero);
check('too expensive, same coin, zero, fractions: refused and nothing moves', (await Promise.all([[mora, 5000, gold], [mora, 1, mora], [mora, 0, gold], [mora, 1.5, gold]].map(async ([a, q, b]) => refusal(cash.exchange(hero, a, q, b))))).every(Boolean) && JSON.stringify(hero) === poor);
await cash.exchange(hero, gold, 1, ducat); await cash.giveCoins(hero, ducat, -cash.holds(hero, ducat));
check('spending the last coin removes the stack', !cash.heldCoins(hero).some((i) => i.flags.waluipedia.coin === 'midland_ducat'));
let profit = false;
for (const a of [...coins, ...cash.NATIVE]) for (const b of [...coins, ...cash.NATIVE]) { if (a !== b) { const got = 7; const cost = cash.quote(a, got, b); if (cash.quote(b, cost, a) < got) profit = true; } }
check('no pair of swaps ever makes money', !profit);
check('typing +5, -3 or 12 over a count', cash.typedCount('+5', 10) === 15 && cash.typedCount('-3', 10) === 7 && cash.typedCount('-30', 10) === 0 && cash.typedCount('12', 10) === 12 && cash.typedCount('abc', 10) === 10);

/* the windows */
const view = w.squareView(folder.id);
check('the square shows both booths and the changer', view.booths.length === 2 && (w.squareHtml(view, coins).match(/class="wmi-booth /g) || []).length === 3);
check('names are escaped', !w.squareHtml(view, coins).includes('<Market>'));
smith.items.forEach((i) => { i.system.quantity = 0; }); fruit.system.currency = { gp: 0 };
const states = Object.fromEntries(w.squareView(folder.id).booths.map((b) => [b.id, b]));
check('sold out shuts the booth; a broke keeper still sells', states[smith.id].state === 'Sold out' && states[smith.id].shut && states[fruit.id].state === 'Not buying' && !states[fruit.id].shut);
game.user.isGM = false;
check('players get no GM buttons', !/restock|remove|data-action="show"/.test(w.squareHtml(w.squareView(folder.id), coins)));
game.user.isGM = true;
const card = w.editStall(catalog, rolled[0], 'count', '30', seeded(1));
check('editing a card: goods, price, money, rubbish', card.lines.length === 30 && card.name === rolled[0].name && w.editStall(catalog, card, 'markup', '200').markup === 2 && w.editStall(catalog, card, 'purse', '0').purse === 0 && w.editStall(catalog, card, 'count', 'x') === card);
const html0 = w.makerHtml({ name: '', place: '', count: 8, tags: [], coin: '', changer: true, stalls: rolled, coins, problem: 'Install X', markets: [] });
check('with a problem the maker says so and Create is off', html0.includes('Install X') && /data-action="create" disabled/.test(html0));

/* scene and removal */
check('stalls are placed once, on the grid', await m.placeStalls(folder.id) === 2 && await m.placeStalls(folder.id) === 0 && scene.tokens.every((t) => t.x % 100 === 0 && t.y % 100 === 0));
await m.placeStalls(second.id); docs.set('keep', { id: 'keep', name: 'Hero', flags: {}, items: [] });

/* the export that feeds the website */
const mi = await import(pathToFileURL(path.join(MOD, 'scripts/mass-import-core.js')).href);
Object.assign(game, { actors: Object.assign(actorsView, { contents: [...docs.values()].map((a) => Object.assign(a, { toObject: () => ({ _id: a.id, name: a.name, flags: a.flags }) })) }), world: { id: 'w' }, system: {} });
const out = await mi.exportAllActors({ download: false });
check('stalls and their folders stay out of the website export', out.actors.length === 1 && out.actors[0].name === 'Hero' && out.folders.length === 0, JSON.stringify(out.folders));

const saved = JSON.parse(JSON.stringify(m.snapshotMarkets()));
check('the export core gets the markets as data, one entry each', saved.length === 2 && saved[0].stalls.length === 2 && saved[0].place === 'The Docks' && saved[0].coin === 'midland_ducat');

await m.removeMarket(folder.id);
check('removal takes this market, its tokens and folder, and nothing else', !m.marketById(folder.id) && !m.stallsOf(folder.id).length && m.stallsOf(second.id).length === 1 && docs.has('keep') && tokensGone.length === 2 && scene.tokens.length === 1);

const other2 = [...docs.values()].find((a) => a.flags['waluipedia-mass-import']?.stall);
const back = await m.restoreMarket({ ...saved[1], name: 'Again', stalls: [{ ...saved[1].stalls[0], cash: 77, goods: saved[1].stalls[0].goods.map(([r, q], i) => [r, i ? q : 0]), extra: [{ name: 'Old Boot', type: 'loot', system: { quantity: 1 }, flags: {} }] }] }, catalog, coins);
const [again] = m.stallsOf(back.id);
check('a saved market comes back with its stock, money and bought loot', again.items.length === other2.items.length && again.items.some((i) => i.name === 'Old Boot') && m.purseCp(again.system.currency) === 77 && again.flags['item-piles'].data.buyPriceModifier === other2.flags['item-piles'].data.buyPriceModifier);
check('… and still restocks to where it first started', await m.restock(again, catalog) === 1 && m.purseCp(again.system.currency) === saved[1].stalls[0].purse);
const files = { ok: true, json: async () => ({ markets: saved }) };
globalThis.fetch = async () => files;
check('only markets this world lacks are offered', (await w.savedMarkets()).map((x) => x.name).join() === 'Test <Market>');
globalThis.fetch = async () => ({ ok: false });
check('no saved file: nothing offered, no error', (await w.savedMarkets()).length === 0);

// a shop opens above the market, and an open shop never blocks the next click
const V2 = class { static _maxZ = 140; };
const had = { foundry: globalThis.foundry, ui: globalThis.ui, piles: game.itempiles };
globalThis.foundry = { ...had.foundry, applications: { api: { ApplicationV2: V2 } } };
const shopApp = { merchant: other2, rendered: false, element: [], position: { zIndex: 100 } };
globalThis.ui = { ...had.ui, windows: {}, notifications: { info() {}, warn() {}, error() {} } };
game.itempiles = { ...had.piles, API: { ...had.piles?.API, renderItemPileInterface: () => { ui.windows[7] = shopApp; setTimeout(() => { shopApp.element = [{ style: {} }]; shopApp.rendered = true; }, 60); return new Promise(() => {}); } } };
let done = false;
const visiting = w.visit(other2.id);
await Promise.race([Promise.resolve(visiting).then(() => { done = true; }), new Promise((r) => setTimeout(r, 1500))]);
check('opening a shop finishes while the shop is still open', done);
check('the shop is lifted above every other window', shopApp.position.zIndex === 141 && shopApp.element[0]?.style.zIndex === 141, shopApp.position.zIndex);
globalThis.foundry = had.foundry; globalThis.ui = had.ui; game.itempiles = had.piles;

// the real wiring: the importer loads the markets itself, and its export carries them
globalThis.Hooks = { on() {}, once() {} };
globalThis.document = { createElement: () => ({}), head: { appendChild() {} } };
game.settings = { register() {}, get() {} };
mi.onInit();
let whole;
for (let i = 0; i < 40 && !whole?.markets; i++) { await new Promise((r) => setTimeout(r, 50)); whole = await mi.exportAllActors({ download: false }); }
check('the whole-world export carries the markets; a folder export does not', whole.markets?.length === 2 && !('markets' in await mi.exportAllActors({ download: false, folderId: 'x' })), whole.markets?.length);

console.log(failed ? `${failed} FAILED` : 'all passed');
process.exitCode = failed ? 1 : 0;
