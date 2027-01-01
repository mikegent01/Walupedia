/**
 * Market stalls: shopkeepers with limited stock and limited money.
 *
 * This file decides what a stall sells and creates it as an Item Piles
 * merchant; Item Piles does all the trading. Nothing in Item Piles is changed.
 * Its D&D 5e support is a separate module ("Item Piles: D&D 5e",
 * itempilesdnd5e). Without that it knows no prices and no coins and calls
 * everything free, so stalls are refused until it is there.
 *
 * Money: the keeper starts with a purse. Players buying adds to it, players
 * selling loot drains it, and an empty purse buys nothing more.
 */
export const MODULE_ID = "waluipedia-mass-import";
const HERE = new URL(import.meta.url);
const [{ itemData }, { buildCatalog, candidates, THEMES, COLORS }, { esc, load, loadCoins, coinPrice, teachItemPiles }] = await Promise.all(
  ["./market-orders.js", "./market-core.js", "./market-money.js"].map((f) => import(new URL(f + HERE.search, HERE).href)));

const G = () => globalThis;
const pick = (list, rng) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
const between = (lo, hi, rng) => lo + Math.floor(rng() * (hi - lo + 1));
const KEEPER_IMG = "icons/environment/people/commoner.webp";

export const catalogFrom = (goods) => buildCatalog({ items: goods.staples }, {
  items: goods.warehouse.map(([id, name, price, category, vendor, rarity]) => ({ id, name, price, category, vendor, rarity })),
});
export async function loadMarket() {
  const [goods, coins] = await Promise.all([load("market-goods.json"), loadCoins()]);
  return { catalog: catalogFrom(goods), coins };
}

/* ------------------------------------------------------ rolling one stall */

const STALL = {
  fruit: "Fruit Stand", vegetable: "Vegetable Cart", bakery: "Bakery Stall", sweet: "Sweet Stand", dairy: "Cheese Stall", meat: "Butcher's Block", fish: "Fish Stall",
  tavern: "Tapster's Cart", herb: "Herb Stall", remedy: "Remedy Stand", flower: "Flower Cart", smith: "Smith's Bench", clothes: "Clothes Rack", book: "Book Stall",
  magic: "Curio Tent", game: "Toy Stand", travel: "Outfitter's Tent", general: "General Stall",
};
const KEEPERS = ["Bramble", "Orsolya", "Pim", "Tansy", "Gorrick", "Odile", "Fennick", "Marzipan", "Huld", "Wicker", "Sorrel", "Bettany", "Dobbin", "Isolde", "Quill", "Rusk", "Maribel", "Thistle", "Ambrose", "Nettle", "Corvin", "Peony", "Barnaby", "Saffron"];
/** The dearest thing a stall will carry, in copper. */
const TOPS = [500, 2500, 10000, 50000, 250000];
/** Where a stall looks when its own kind of goods runs short. */
const NEAR = {
  fruit: ["vegetable", "sweet"], vegetable: ["fruit", "herb"], bakery: ["sweet", "dairy"], sweet: ["bakery", "fruit"], dairy: ["bakery", "meat"], meat: ["fish", "dairy"],
  fish: ["meat", "tavern"], tavern: ["bakery", "meat"], herb: ["remedy", "flower"], remedy: ["herb", "magic"], flower: ["herb", "fruit"], smith: ["travel", "general"],
  clothes: ["travel", "general"], book: ["magic", "general"], magic: ["remedy", "book"], game: ["sweet", "general"], travel: ["smith", "general"], general: ["travel", "smith"],
};

/** Goods for one stall: its own theme first, then its neighbours, then general goods. `added` counts the borrowed ones. */
export function stockFor(catalog, { tag, count, maxCp = Infinity, rng = Math.random }) {
  const out = new Map();
  let own = 0;
  for (const [i, tags] of [[tag], NEAR[tag] ?? [], ["general"]].entries()) {
    if (out.size >= count) break;
    const { staples, oddities } = candidates(catalog, { tags, maxCp, rng });
    // everyday goods fill the stall; the warehouse's oddities get about a quarter, or whatever is left over
    const share = Math.max(Math.round(count / 4), count - out.size - staples.length);
    for (const item of [...staples.slice(0, Math.max(0, count - out.size - Math.min(share, oddities.length))), ...oddities, ...staples]) {
      if (out.size >= count) break;
      out.set(item.ref, item);
    }
    if (i === 0) own = out.size;
  }
  return { items: [...out.values()], added: out.size - own };
}

const stockCount = (cp, rng) => (cp < 100 ? between(6, 30, rng) : cp < 1000 ? between(2, 10, rng) : cp < 10000 ? between(1, 4, rng) : 1);

/** Everything about a stall is random unless given. `count` has no upper limit. */
export function rollStall(catalog, { tag, count, markup, maxCp, purse, keeper, name, color, rng = Math.random } = {}) {
  const theme = THEMES.find((t) => t.tag === tag) ?? pick(THEMES, rng);
  const who = keeper ?? pick(KEEPERS, rng);
  const top = maxCp ?? pick(TOPS, rng);
  const { items, added } = stockFor(catalog, { tag: theme.tag, count: count ?? between(6, 16, rng), maxCp: top, rng });
  return {
    tag: theme.tag, keeper: who, name: name ?? `${who}'s ${STALL[theme.tag]}`, color: color ?? pick(COLORS, rng), maxCp: top, added,
    markup: markup ?? between(80, 150, rng) / 100, purse: purse ?? between(20, 300, rng) * 100,
    lines: items.map((item) => ({ item, qty: stockCount(item.cp, rng) })),
  };
}

/** A whole market: kinds spread evenly, keepers not repeated until the names run out. */
export function rollMarket(catalog, { count = 8, tags = [], rng = Math.random } = {}) {
  const kinds = THEMES.map((t) => t.tag).filter((t) => !tags.length || tags.includes(t));
  const stalls = [];
  let bag = [];
  for (let i = 0; i < count; i++) {
    if (!bag.length) bag = [...kinds];
    stalls.push(addStall(catalog, stalls, { tag: bag.splice(Math.floor(rng() * bag.length), 1)[0], rng }));
  }
  return stalls;
}

/** One more stall whose keeper is not already in the market. */
export function addStall(catalog, stalls, options = {}) {
  const rng = options.rng ?? Math.random;
  const used = new Set(stalls.map((s) => s.keeper));
  const free = KEEPERS.filter((k) => !used.has(k));
  return rollStall(catalog, { ...options, keeper: pick(free.length ? free : KEEPERS, rng) });
}

/* ------------------------------------------------- as Foundry documents */

function goodsItem({ item, qty }, stall, coin) {
  const data = itemData({ key: item.ref, name: item.name, qty, cp: item.cp, kind: item.kind, img: item.img, desc: item.desc, weight: item.weight }, { shop: stall.name, place: "" });
  const second = coin && coinPrice(item.cp, stall.markup, coin);
  if (second) data.flags["item-piles"] = { item: { prices: [[second]] } };
  return data;
}

const purseOf = (cp) => ({ pp: 0, ep: 0, gp: Math.floor(cp / 100), sp: Math.floor((cp % 100) / 10), cp: cp % 10 });
export const purseCp = (c) => Math.round((c?.pp || 0) * 1000 + (c?.gp || 0) * 100 + (c?.ep || 0) * 50 + (c?.sp || 0) * 10 + (c?.cp || 0));

/** What the module remembers about a stall: enough to restock it later. */
const stallFlag = (stall, market) => ({ market, tag: stall.tag, keeper: stall.keeper, color: stall.color, maxCp: stall.maxCp, markup: stall.markup, purse: stall.purse, stock: stall.stock ?? stall.lines.map((l) => [l.item.ref, l.qty]) });

/** The actor Item Piles will treat as a merchant, on the map or off it. */
export function stallActor(stall, { folder = null, coin = null } = {}) {
  const pile = {
    enabled: true, type: "merchant", infiniteQuantity: false, infiniteCurrencies: false, keepZeroQuantity: false, displayQuantity: "yes", logMerchantActivity: true,
    purchaseOnly: false, onlyAcceptBasePrice: true, buyPriceModifier: stall.markup, sellPriceModifier: 0.5, description: `<p>Run by ${esc(stall.keeper)}.</p>`,
  };
  return {
    name: stall.name, type: "npc", img: KEEPER_IMG, folder, system: { currency: purseOf(stall.cash ?? stall.purse) },
    prototypeToken: { name: stall.name, actorLink: true, displayName: 50, disposition: 0, texture: { src: KEEPER_IMG }, flags: { "item-piles": { data: structuredClone(pile) } } },
    items: [...stall.lines.map((l) => goodsItem(l, stall, coin)), ...(stall.extra ?? [])],
    flags: { "item-piles": { data: pile }, [MODULE_ID]: { stall: stallFlag(stall, folder) } },
  };
}

/** Why stalls cannot work here yet, in words a GM can act on; null when all is well. */
export function whyNot() {
  const g = G();
  const mods = g.game?.modules;
  if (!mods?.get("item-piles")?.active || !g.game.itempiles?.API) return "Market stalls need the Item Piles module switched on in this world.";
  if (!g.game.itempiles.API.ITEM_PRICE_ATTRIBUTE || !g.game.itempiles.API.CURRENCIES?.length) {
    const seen = mods.get("itempilesdnd5e");
    return `Item Piles does not know D&D prices yet, so everything would be free. ${seen ? "Switch on" : "Install"} the module “Item Piles: D&D 5e”${seen ? " in Manage Modules" : " (free, in Foundry's module list) and switch it on"}, then reload.`;
  }
  return null;
}

/* ---------------------------------------------- markets in the world */

const flagOf = (doc, key) => doc?.flags?.[MODULE_ID]?.[key];
/** A market is a folder that says so: { place, coin, changer }. */
export const markets = () => [...G().game.folders].filter((f) => f.type === "Actor" && typeof flagOf(f, "market") === "object");
export const marketById = (id) => markets().find((f) => f.id === id) ?? null;
export const stallsOf = (id) => [...G().game.actors].filter((a) => flagOf(a, "stall")?.market === id).sort((a, b) => a.name.localeCompare(b.name));
export const goodsOf = (actor) => [...actor.items].filter((i) => !i.flags?.waluipedia?.coin && (Number(i.system?.quantity) || 0) > 0);

async function marketFolder(name, about) {
  const g = G();
  const top = [...g.game.folders].find((f) => f.type === "Actor" && f.name === "Markets" && !f.folder)
    ?? await g.Folder.create({ name: "Markets", type: "Actor", color: "#a63d2f", flags: { [MODULE_ID]: { market: true } } });
  return g.Folder.create({ name, type: "Actor", folder: top.id, color: "#a63d2f", flags: { [MODULE_ID]: { market: about } } });
}

export async function createMarket({ name, place = "", stalls, coin = null, changer = false }) {
  const g = G();
  const title = String(name ?? "").trim();
  const problem = whyNot() ?? (!title ? "Give the market a name first." : !stalls.length ? "Add at least one stall first."
    : markets().some((f) => f.name.toLowerCase() === title.toLowerCase()) ? `There is already a market called ${title}. Choose another name, or remove that one.` : null);
  if (problem) throw new Error(problem);
  await teachItemPiles(await loadCoins());
  const folder = await marketFolder(title, { place: String(place).trim(), coin: coin?.id ?? null, changer });
  try {
    await g.Actor.createDocuments(stalls.map((s) => stallActor(s, { folder: folder.id, coin })));
  } catch (err) { await folder.delete?.(); throw err; }
  return folder;
}

const coinOf = async (folder) => (await loadCoins()).find((c) => c.id === flagOf(folder, "market")?.coin) ?? null;
const lineOf = (item) => item.flags?.waluipedia?.marketItem;

/** Every market as plain data for the world export: goods by reference, bought loot whole. */
export function snapshotMarkets() {
  return markets().map((f) => ({
    id: f.id, name: f.name, ...flagOf(f, "market"),
    stalls: stallsOf(f.id).map((a) => {
      const { market, ...about } = flagOf(a, "stall");
      const items = [...a.items];
      return {
        name: a.name, ...about, cash: purseCp(a.system.currency), goods: items.filter(lineOf).map((i) => [lineOf(i), Number(i.system.quantity) || 0]),
        extra: items.filter((i) => !lineOf(i)).map((i) => { const { _id, folder, sort, ...rest } = i.toObject?.() ?? i; return rest; }),
      };
    }),
  }));
}

/** A saved market back in the world, with the stock and money it had when it was saved. */
export function restoreMarket(saved, catalog, coins) {
  const stalls = saved.stalls.map(({ goods, ...s }) => ({ ...s, lines: goods.filter(([ref, qty]) => qty > 0 && catalog.byRef.has(ref)).map(([ref, qty]) => ({ item: catalog.byRef.get(ref), qty })) }));
  return createMarket({ ...saved, stalls, coin: coins.find((c) => c.id === saved.coin) ?? null });
}

/** Fill the shelves and the purse back up to where they started. Loot bought from players stays. */
export async function restock(actor, catalog) {
  const stall = flagOf(actor, "stall");
  const coin = await coinOf(marketById(stall.market));
  const have = new Map([...actor.items].map((i) => [lineOf(i), i]));
  const fresh = [], more = [];
  for (const [ref, qty] of stall.stock) {
    const item = have.get(ref), source = catalog.byRef.get(ref);
    if (item) { if ((Number(item.system.quantity) || 0) < qty) more.push({ _id: item.id, "system.quantity": qty }); } else if (source) fresh.push(goodsItem({ item: source, qty }, { name: actor.name, markup: stall.markup }, coin));
  }
  if (more.length) await actor.updateEmbeddedDocuments("Item", more);
  if (fresh.length) await actor.createEmbeddedDocuments("Item", fresh);
  if (purseCp(actor.system.currency) < stall.purse) await actor.update({ "system.currency": purseOf(stall.purse) });
  return more.length + fresh.length;
}

/** New goods, prices and purse for the same keeper. Everything on the shelf goes. */
export async function reroll(actor, catalog, rng = Math.random) {
  const old = flagOf(actor, "stall");
  const coin = await coinOf(marketById(old.market));
  const stall = rollStall(catalog, { tag: old.tag, keeper: old.keeper, name: actor.name, color: old.color, rng });
  const gone = [...actor.items].map((i) => i.id);
  await actor.createEmbeddedDocuments("Item", stall.lines.map((l) => goodsItem(l, stall, coin)));
  if (gone.length) await actor.deleteEmbeddedDocuments("Item", gone);
  await actor.update({ "system.currency": purseOf(stall.purse), [`flags.${MODULE_ID}.stall`]: stallFlag(stall, old.market) });
  await G().game.itempiles.API.updateItemPile(actor, { buyPriceModifier: stall.markup });
}

/** Put every stall not yet on the scene in rows around the middle of the GM's view. */
export async function placeStalls(id) {
  const g = G();
  const scene = g.canvas?.scene;
  if (!scene) throw new Error("open a scene first");
  const there = new Set([...scene.tokens].map((t) => t.actorId));
  const todo = stallsOf(id).filter((a) => !there.has(a.id));
  const size = scene.grid?.size ?? 100, wide = Math.ceil(Math.sqrt(todo.length));
  const mid = g.canvas.stage?.pivot ?? { x: 0, y: 0 };
  const snap = (v) => Math.max(0, Math.round(v / size) * size);
  const tokens = [];
  for (const [i, actor] of todo.entries()) {
    const token = await actor.getTokenDocument({ x: snap(mid.x + ((i % wide) - (wide - 1) / 2) * size * 2), y: snap(mid.y + (Math.floor(i / wide) - (wide - 1) / 2) * size * 2) });
    tokens.push(token.toObject());
  }
  if (tokens.length) await scene.createEmbeddedDocuments("Token", tokens);
  return tokens.length;
}

/** Only this market's stalls, their tokens and its folder. Anything else filed there moves up a level. */
export async function removeMarket(id) {
  const g = G();
  const folder = marketById(id);
  if (!folder) return 0;
  const ids = stallsOf(id).map((a) => a.id);
  for (const scene of g.game.scenes ?? []) {
    const tokens = [...scene.tokens].filter((t) => ids.includes(t.actorId)).map((t) => t.id);
    if (tokens.length) await scene.deleteEmbeddedDocuments("Token", tokens);
  }
  if (ids.length) await g.Actor.deleteDocuments(ids);
  await folder.delete({ deleteSubfolders: false, deleteContents: false });
  return ids.length;
}
