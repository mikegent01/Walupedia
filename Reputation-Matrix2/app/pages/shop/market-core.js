/**
 * Custom shops — the shared, DOM-free half.
 *
 * A shop IS its link: the stock list is deflated into the URL fragment, so a
 * link works on the static public site with no server and nothing to commit.
 * Checkout produces an order code the same way; the Foundry module
 * (Foundry/mass_import/scripts/market-orders.js) decodes it at the table.
 *
 * Prices are whole copper pieces everywhere.
 * Used by shop-maker.js, market.js and tools/tests/test-custom-shops.mjs.
 */
export const SHOP_PREFIX = 'WSHOP1.';
export const ORDER_PREFIX = 'WMARKET1.';
export const KINDS = ['food', 'potion', 'trinket', 'gear', 'clothing', 'tool', 'loot'];
export const COLORS = ['#a63d2f', '#2f6b4f', '#5b3a86', '#9a6412', '#1f5f86', '#8a2f5c'];
export const MAX_ITEMS = 60;
export const MAX_QTY = 99;
const MAX_CP = 1e12;

/* ------------------------------------------------------------------ codec */

const toB64 = (bytes) => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64 = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

export async function pack(prefix, value) {
  return prefix + toB64(await pipe(new TextEncoder().encode(JSON.stringify(value)), new CompressionStream('deflate-raw')));
}

export async function unpack(prefix, text) {
  const at = String(text ?? '').indexOf(prefix);
  if (at < 0) throw new Error('no code found');
  const body = String(text).slice(at + prefix.length).match(/^[A-Za-z0-9_-]+/)?.[0] ?? '';
  return JSON.parse(new TextDecoder().decode(await pipe(fromB64(body), new DecompressionStream('deflate-raw'))));
}

/* ------------------------------------------------------------------ money */

export function money(cp) {
  let left = Math.max(0, Math.round(Number(cp) || 0));
  const out = [];
  for (const [unit, value] of [['gp', 100], ['sp', 10], ['cp', 1]]) {
    const n = Math.floor(left / value);
    if (n) out.push(`${n.toLocaleString('en-US')} ${unit}`);
    left -= n * value;
  }
  return out.join(' ') || 'free';
}

const clampInt = (v, lo, hi, fallback = lo) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
};
const clip = (v, n) => String(v ?? '').trim().slice(0, n);

/* ---------------------------------------------------------- the catalogue */

const FOODISH = /\b(apple|banana|bread|loaf|cake|pie|cheese|soup|stew|berry|berries|cherry|fruit|mushroom|egg|fish|meat|steak|honey|candy|chocolate|tea|coffee|ale|beer|wine|juice|milk|snack|sandwich|pizza|pasta|lasagna|garlic|noodles?|cookie|donut)s?\b/i;
const POTIONISH = /\b(potion|elixir|tonic|antidote|philter|serum|syrup)s?\b/i;

export function warehouseKind(row) {
  if (row.category === 'consumables') return POTIONISH.test(row.name) ? 'potion' : FOODISH.test(row.name) ? 'food' : 'trinket';
  return row.category === 'equipment' ? 'gear' : 'loot';
}

/** Icons from Foundry's own core set; every path is checked against the image library by the test. */
const ICONS = [
  [/potion|elixir|tonic|serum|syrup/i, 'icons/consumables/potions/bottle-round-corked-red.webp'],
  [/mushroom/i, 'icons/consumables/mushrooms/mushroom-spotted-red.webp'],
  [/apple/i, 'icons/consumables/fruit/apple-ripe-red.webp'],
  [/banana/i, 'icons/consumables/fruit/banana-ripe-yellow.webp'],
  [/berry|berries/i, 'icons/consumables/fruit/strawberry-ripe-red.webp'],
  [/cherry/i, 'icons/consumables/fruit/cherry-stemmed-red.webp'],
  [/grape/i, 'icons/consumables/fruit/grapes-bunch-purple.webp'],
  [/bread|loaf|cake|pie/i, 'icons/consumables/grains/bread-loaf-boule-tan.webp'],
  [/cheese/i, 'icons/consumables/food/cheese-wheel-round-yellow.webp'],
  [/fish/i, 'icons/consumables/meat/fish-whole-blue.webp'],
  [/ale|beer|wine|brew/i, 'icons/consumables/drinks/alcohol-beer-stein-wooden-brown.webp'],
  [/\bring\b/i, 'icons/equipment/finger/ring-band-engraved-scrolls-gold.webp'],
  [/book|tome|diary/i, 'icons/sundries/books/book-worn-brown.webp'],
  [/scroll|map|letter|decree/i, 'icons/sundries/scrolls/scroll-plain-tan.webp'],
  [/cloak|cape/i, 'icons/equipment/back/cloak-brown-fur-brown.webp'],
  [/\bhat\b|cap\b/i, 'icons/equipment/head/hat-belted-simple-brown.webp'],
  [/glove/i, 'icons/equipment/hand/glove-cuffed-leather-brown-gold.webp'],
  [/hammer/i, 'icons/tools/hand/hammer-and-nail.webp'],
  [/torch/i, 'icons/sundries/lights/torch-brown-lit.webp'],
  [/lantern/i, 'icons/sundries/lights/lantern-bullseye-signal-copper.webp'],
];
export const FALLBACK_ICONS = {
  food: 'icons/consumables/food/bowl-stew-brown.webp', potion: 'icons/consumables/potions/bottle-round-corked-red.webp',
  trinket: 'icons/containers/bags/pouch-leather-brown-green.webp', gear: 'icons/containers/bags/pack-leather-black-brown.webp',
  clothing: 'icons/equipment/chest/shirt-collared-brown.webp', tool: 'icons/tools/hand/hammer-and-nail.webp',
  loot: 'icons/containers/bags/pouch-leather-brown-green.webp',
};
export const iconFor = (name, kind) => (ICONS.find(([re]) => re.test(name)) || [])[1] || FALLBACK_ICONS[kind] || FALLBACK_ICONS.loot;
export const allIcons = () => [...ICONS.map((r) => r[1]), ...Object.values(FALLBACK_ICONS)];

/** Both sources as one list: everyday goods first, then Wario's warehouse. */
export function buildCatalog(staples, index) {
  const list = [];
  for (const s of staples?.items ?? []) {
    list.push({ ref: `s:${s.id}`, name: s.name, emoji: s.emoji, cp: s.cp, tags: s.tags, kind: s.kind, weight: s.weight, img: s.img, desc: s.desc, vendor: '', staple: true });
  }
  for (const w of index?.items ?? []) {
    const kind = warehouseKind(w);
    list.push({
      ref: `w:${w.id}`, name: w.name, emoji: w.icon || '📦', cp: clampInt(Number(w.price) * 100, 1, MAX_CP, 100), tags: [], kind,
      weight: 1, img: iconFor(w.name, kind), desc: '', category: w.category || '', rarity: w.rarity || '', vendor: String(w.vendor || ''), src: w.src, staple: false,
    });
  }
  return { list, byRef: new Map(list.map((x) => [x.ref, x])) };
}

/* ------------------------------------------------------ choosing the stock */

const FOOD = ['consumables'];
/** words = what in the shop's name or notes points here; names = what a warehouse item must be called to belong. */
export const THEMES = [
  { tag: 'fruit', label: 'Fruit', words: 'fruit orchard fruiterer greengrocer', names: 'fruit apple banana berry berries cherry cherries grape melon orange lemon pear peach plum', cats: FOOD },
  { tag: 'vegetable', label: 'Vegetables', words: 'vegetable veg greengrocer farm produce farmer', names: 'vegetable garlic carrot potato onion turnip pumpkin cabbage radish mushroom', cats: FOOD },
  { tag: 'bakery', label: 'Bakery', words: 'baker bakery bread pastry cake', names: 'bread loaf cake pie bun pastry cookie doughnut donut', cats: FOOD },
  { tag: 'sweet', label: 'Sweets', words: 'sweet candy confectioner confectionery chocolate dessert', names: 'candy chocolate sweet lollipop honey cookie cake', cats: FOOD },
  { tag: 'dairy', label: 'Dairy', words: 'dairy cheese cheesemonger milk egg farm', names: 'cheese milk egg butter', cats: FOOD },
  { tag: 'meat', label: 'Butcher', words: 'butcher meat', names: 'meat steak sausage ham bacon jerky', cats: FOOD },
  { tag: 'fish', label: 'Fish', words: 'fish fishmonger seafood harbor harbour dock', names: 'fish salmon crab shrimp eel chowder', cats: FOOD },
  { tag: 'tavern', label: 'Tavern', words: 'tavern inn pub bar alehouse brewery drink kitchen cafe restaurant', names: 'ale beer wine whiskey brew stew soup coffee tea rum mead', cats: FOOD },
  { tag: 'herb', label: 'Herbs & spice', words: 'herb herbalist spice tea', names: 'herb spice tea root moss leaf', cats: FOOD },
  { tag: 'remedy', label: 'Remedies', words: 'potion apothecary alchemist alchemy healer medicine remedy remedies clinic', names: 'potion elixir tonic salve antidote bandage healing', cats: FOOD },
  { tag: 'flower', label: 'Flowers', words: 'flower florist garden', names: 'flower rose bouquet petal lily', cats: ['consumables', 'curiosities'] },
  { tag: 'smith', label: 'Smithy & tools', words: 'smith smithy blacksmith forge tool hardware ironmonger weapon armor armour armory armoury', names: 'sword axe hammer shield dagger spear armor helm helmet blade', cats: ['equipment'] },
  { tag: 'clothes', label: 'Clothing', words: 'clothes clothing tailor hat boot cobbler fashion robe', names: 'hat cloak boots gloves robe cape shirt coat scarf mask', cats: ['equipment', 'curiosities'] },
  { tag: 'book', label: 'Books & paper', words: 'book bookshop library scroll scribe stationer map', names: 'book tome scroll map journal diary manual', cats: ['equipment', 'curiosities', 'consumables'] },
  { tag: 'magic', label: 'Magic', words: 'magic arcane wizard enchanted witch occult', names: 'wand amulet orb crystal charm rune ring staff enchanted', cats: ['equipment', 'curiosities'] },
  { tag: 'game', label: 'Games & toys', words: 'game toy gambling casino carnival fair', names: 'game toy dice card cards puzzle doll plush', cats: ['equipment', 'curiosities'] },
  { tag: 'travel', label: 'Travel gear', words: 'travel outfitter adventurer adventuring expedition camp caravan', names: 'rope lantern torch tent backpack compass map satchel', cats: ['equipment'] },
  { tag: 'general', label: 'General goods', words: 'general store goods trading post emporium sundries', names: 'lantern bag soap bell rope bucket', cats: ['equipment', 'curiosities'] },
];

const words = (s) => String(s ?? '').toLowerCase().replace(/['’]s\b/g, '').match(/[a-z]+/g) ?? [];
const singular = (w) => (w.length > 4 && w.endsWith('ies') ? `${w.slice(0, -3)}y` : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
const bag = (s) => new Set(words(s).map(singular));
const GENERIC = new Set(['the', 'and', 'of', 'a', 'an', 'in', 'at', 'to', 'for', 'with', 'shop', 'store', 'market', 'stall', 'stand', 'only', 'all', 'sell', 'some', 'good', 'house', 'old', 'big', 'little', 'item', 'thing', 'cheap'].map(singular));

/** Which themes the shop's name and notes ask for ([] when none is recognised). */
export function themesFor(text) {
  const has = bag(text);
  return THEMES.filter((t) => [...bag(t.words)].some((w) => has.has(w)));
}

function shuffled(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/**
 * Everything that fits, best first — no AI involved.
 * tags: chosen themes; empty means "work it out from the text".
 */
export function candidates(catalog, { text = '', place = '', tags = [], warehouse = true, maxCp = Infinity, rng = Math.random } = {}) {
  const themes = tags.length ? THEMES.filter((t) => tags.includes(t.tag)) : themesFor(text);
  const placeWords = [...bag(place)].filter((w) => !GENERIC.has(w));
  const loose = [...bag(text)].filter((w) => w.length > 2 && !GENERIC.has(w) && !placeWords.includes(w));
  const picked = new Set(themes.map((t) => t.tag));
  const rules = themes.map((t) => ({ names: bag(t.names), cats: new Set(t.cats) }));
  const staples = [], oddities = [];
  for (const item of catalog.list) {
    if (item.cp > maxCp) continue;
    const name = bag(item.name);
    if (item.staple) {
      const at = item.tags.findIndex((t) => picked.has(t));
      if (at >= 0) staples.push([at, item]);
      else if (!themes.length && loose.some((w) => name.has(w))) staples.push([0, item]);
      continue;
    }
    if (!warehouse || item.category === 'services' || /^recipe\b/i.test(item.name)) continue;
    const fits = themes.length
      ? rules.some((r) => r.cats.has(item.category) && [...r.names].some((w) => name.has(singular(w))))
      : loose.some((w) => name.has(w));
    if (!fits) continue;
    const vendor = bag(item.vendor.replace(/_/g, ' '));
    oddities.push([placeWords.some((w) => vendor.has(w)) ? 0 : 1, item]);
  }
  if (!staples.length && !oddities.length && !themes.length) return candidates(catalog, { text, place, tags: ['general'], warehouse, maxCp, rng });
  const order = (rows) => shuffled(rows, rng).sort((a, b) => a[0] - b[0]).map((r) => r[1]);
  return { themes, staples: order(staples), oddities: order(oddities) };
}

/** Everyday goods fill the stall; warehouse oddities get a quarter of it, or whatever is left over. */
export function chooseStock(catalog, options = {}) {
  const count = clampInt(options.count ?? 30, 1, MAX_ITEMS);
  const { staples, oddities } = candidates(catalog, options);
  const share = Math.min(oddities.length, Math.max(Math.round(count / 4), count - staples.length));
  const base = staples.slice(0, count - share);
  return [...base, ...oddities.slice(0, count - base.length)];
}

/** A catalogue item as a line on a stall. */
export const stockLine = (item, markup = 1) => ({
  ref: item.ref, name: item.name, emoji: item.emoji, kind: item.kind, desc: item.desc, weight: item.weight, img: item.img, src: item.src,
  cp: clampInt(item.cp * markup, 1, MAX_CP, 1), base: item.cp, max: 0,
});

export function customLine({ name, emoji, cp, kind, desc, max = 0 }) {
  const k = KINDS.includes(kind) ? kind : 'loot';
  const n = clip(name, 80) || 'Unnamed item';
  const price = clampInt(cp, 0, MAX_CP, 100);
  return { ref: 'c', name: n, emoji: clip(emoji, 8) || '📦', kind: k, desc: clip(desc, 300), weight: 1, img: iconFor(n, k), cp: price, base: price, max: clampInt(max, 0, MAX_QTY, 0) };
}

/* ------------------------------------------------------------ LM Studio */

export function aiPrompt(shop, options, stock) {
  const pool = [...stock.staples.slice(0, 60), ...stock.oddities.slice(0, 40)];
  const system = 'You stock market stalls for a fantasy tabletop campaign. Answer with one JSON object and nothing else.';
  const user = [
    `Shop: ${shop.name}`, `Location: ${shop.place || 'unspecified'}`, `What it sells: ${options.notes || 'judge from the name'}`,
    `Choose up to ${options.count} items that truly belong in this shop. Use ids from the list. You may also invent up to 5 new items that suit the shop.`,
    'Write a one-sentence tagline and a shopkeeper name.',
    'Shape: {"tagline":"","keeper":"","pick":["id"],"new":[{"name":"","emoji":"","price_cp":5,"kind":"food|potion|trinket|gear|clothing|tool|loot","desc":"one sentence"}]}',
    '100 cp = 1 gp. An apple costs 2 cp.', 'Items (id = name):', ...pool.map((x) => `${x.ref} = ${x.name}`),
  ].join('\n');
  return { system, messages: [{ role: 'user', content: user }], temperature: 0.7, max_tokens: 2048 };
}

/** The model's answer → lines. Unknown ids are dropped; throws when nothing usable came back. */
export function readAi(text, catalog, { count = 30, markup = 1 } = {}) {
  const raw = String(text ?? '');
  const from = raw.indexOf('{'), to = raw.lastIndexOf('}');
  if (from < 0 || to < from) throw new Error('the model did not answer with a stock list');
  let doc;
  try { doc = JSON.parse(raw.slice(from, to + 1)); } catch { throw new Error('the model\'s stock list was cut short or malformed'); }
  const lines = [];
  for (const ref of new Set(Array.isArray(doc.pick) ? doc.pick.map(String) : [])) {
    const item = catalog.byRef.get(ref);
    if (item) lines.push(stockLine(item, markup));
  }
  for (const n of Array.isArray(doc.new) ? doc.new.slice(0, 5) : []) {
    if (n?.name) lines.push(customLine({ ...n, cp: clampInt(Number(n.price_cp) * markup, 1, MAX_CP, 100) }));
  }
  if (!lines.length) throw new Error('the model picked nothing from the list');
  return { lines: lines.slice(0, count), tagline: clip(doc.tagline, 160), keeper: clip(doc.keeper, 60) };
}

/* ------------------------------------------------------------- shop links */

export async function encodeShop(shop) {
  const rows = shop.lines.slice(0, MAX_ITEMS).map((l) => {
    const row = l.ref === 'c' ? ['c', l.cp, l.max || 0, l.name, l.emoji, l.kind, l.desc] : [l.ref, l.cp];
    if (l.ref !== 'c' && l.max) row.push(l.max);
    return row;
  });
  return pack(SHOP_PREFIX, { n: shop.name, l: shop.place, k: shop.keeper, t: shop.tagline, c: shop.color || 0, i: rows });
}

/** resolve(refs) supplies the catalogue; missing ids are counted, not fatal. */
export async function decodeShop(text, getCatalog) {
  const d = await unpack(SHOP_PREFIX, text);
  const rows = Array.isArray(d.i) ? d.i.slice(0, MAX_ITEMS) : [];
  const catalog = await getCatalog({ warehouse: rows.some((r) => String(r?.[0]).startsWith('w:')) });
  let missing = 0;
  const lines = [];
  for (const row of rows) {
    if (!Array.isArray(row)) continue;
    const [ref, cp, max = 0, name, emoji, kind, desc] = row;
    if (ref === 'c') { lines.push(customLine({ name, emoji, cp, kind, desc, max })); continue; }
    const item = catalog.byRef.get(String(ref));
    if (!item) { missing++; continue; }
    lines.push({ ...stockLine(item), cp: clampInt(cp, 0, MAX_CP, item.cp), max: clampInt(max, 0, MAX_QTY, 0) });
  }
  return { name: clip(d.n, 80) || 'Unnamed shop', place: clip(d.l, 80), keeper: clip(d.k, 60), tagline: clip(d.t, 160), color: clampInt(d.c, 0, COLORS.length - 1, 0), lines, missing };
}

/* ------------------------------------------------------------ order codes */

/** Self-contained: the module at the table never has to reach the website. */
export function encodeOrder({ id, shop, buyer, entries }) {
  return pack(ORDER_PREFIX, {
    o: id, s: shop.name, l: shop.place, b: clip(buyer, 60),
    x: entries.map(({ line, qty }) => [line.ref === 'c' ? `c:${line.name}` : line.ref, line.name, clampInt(qty, 1, line.max || MAX_QTY, 1), line.cp, line.kind, line.img, clip(line.desc, 300), line.weight]),
  });
}

/* ------------------------------------------------------- loading (browser) */

const DATA = new URL('../../../data/', import.meta.url);
const cache = {};
const load = (path) => (cache[path] ??= fetch(new URL(path, DATA)).then((r) => { if (!r.ok) throw new Error(`${path}: ${r.status}`); return r.json(); }).catch((e) => { delete cache[path]; throw e; }));

/** The warehouse index is 1.8 MB, so a buyer only fetches it when the stall needs it. */
export async function loadCatalog({ warehouse = true } = {}) {
  const [staples, index] = await Promise.all([load('custom-shops/staples.json'), warehouse ? load('commerce/shop-index.json') : null]);
  return buildCatalog(staples, index);
}

/** A warehouse item's description lives in its own module; fetched only when someone asks. */
export async function describe(line) {
  if (line.desc || !line.src) return line.desc;
  const file = String(line.src).match(/items_\w+\.js$/)?.[0];
  if (!file) return '';
  const id = line.ref.slice(2);
  const mod = await import(new URL(`shop-items/${file}`, DATA).href);
  for (const group of Object.values(mod)) {
    const hit = Object.values(group ?? {}).find((x) => x?.id === id);
    if (hit) { line.desc = clip(hit.description, 300); break; }
  }
  return line.desc;
}
