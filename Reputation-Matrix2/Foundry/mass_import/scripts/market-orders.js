/**
 * Market orders — the Foundry end of the custom shops
 * (Reputation-Matrix2/app/pages/shop/market-core.js writes the codes).
 *
 * Anyone pastes an order code (WMARKET1.…) into chat. It becomes a chat card
 * listing the goods. Only a GM sees the buttons: charge the coins and hand the
 * items over, hand them over free, or decline. A code is delivered once.
 *
 * Everything in a code is typed by a player as far as this file is concerned:
 * types, icons and numbers are checked and all text is escaped.
 */
const MODULE_ID = "waluipedia-mass-import";
const PREFIX = "WMARKET1.";
const SETTING = "marketOrdersDone";
const COINS = { cp: 1, sp: 10, ep: 50, gp: 100, pp: 1000 };
const FALLBACK_IMG = "icons/svg/item-bag.svg";
const TYPES = {
  food: ["consumable", "food"], potion: ["consumable", "potion"], trinket: ["consumable", "trinket"],
  gear: ["equipment", "trinket"], clothing: ["equipment", "clothing"], tool: ["tool", ""], loot: ["loot", ""],
};
const G = () => globalThis;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const notify = (kind, msg) => G().ui?.notifications?.[kind]?.(msg);
const int = (v, lo, hi) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo; };

export function money(cp) {
  const out = [];
  let left = cp;
  for (const unit of ["gp", "sp", "cp"]) { const n = Math.floor(left / COINS[unit]); if (n) out.push(`${n} ${unit}`); left -= n * COINS[unit]; }
  return out.join(" ") || "free";
}

/** Code (with any text around it) → a checked order, or an Error a player can read. */
export async function readOrder(text) {
  const body = String(text ?? "").split(PREFIX)[1]?.match(/^[A-Za-z0-9_-]+/)?.[0];
  if (!body) throw new Error("no order code found");
  let d;
  try {
    const bytes = Uint8Array.from(atob(body.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    d = JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text());
  } catch { throw new Error("the order code is incomplete; copy the whole thing again"); }
  return checkOrder({
    id: d?.o, shop: d?.s, place: d?.l, buyer: d?.b,
    lines: (Array.isArray(d?.x) ? d.x : []).map((r) => ({ key: r?.[0], name: r?.[1], qty: r?.[2], cp: r?.[3], kind: r?.[4], img: r?.[5], desc: r?.[6], weight: r?.[7] })),
  });
}

/** Run again on the card's flags at approval: a player owns the message they posted. */
export function checkOrder(o) {
  const id = String(o?.id ?? "").slice(0, 40);
  const lines = (Array.isArray(o?.lines) ? o.lines : []).slice(0, 60).map((l) => ({
    key: String(l?.key ?? "").slice(0, 120), name: String(l?.name || "Unnamed item").slice(0, 80), qty: int(l?.qty, 1, 99), cp: int(l?.cp, 0, 1e12),
    kind: Object.hasOwn(TYPES, l?.kind) ? l.kind : "loot", img: /^icons\/[\w\-/]+\.(webp|svg)$/.test(l?.img) ? l.img : FALLBACK_IMG,
    desc: String(l?.desc ?? "").slice(0, 300), weight: Math.min(1000, Math.max(0, Number(l?.weight) || 0)),
  }));
  if (!/^[\w-]+$/.test(id) || !lines.length) throw new Error("the order code has nothing in it");
  return { id, shop: String(o.shop || "Market").slice(0, 80), place: String(o.place ?? "").slice(0, 80), buyer: String(o.buyer ?? "").slice(0, 60), lines };
}

export const totalOf = (order) => order.lines.reduce((n, l) => n + l.cp * l.qty, 0);

/** Smallest coins first, change back in gp/sp/cp. null = cannot afford it. */
export function pay(purse, cost) {
  const left = { ...purse };
  let need = cost;
  for (const [unit, value] of Object.entries(COINS)) {
    if (need <= 0) break;
    const have = Math.max(0, Math.floor(Number(left[unit]) || 0));
    const use = Math.min(have, Math.ceil(need / value));
    left[unit] = have - use;
    need -= use * value;
  }
  if (need > 0) return null;
  let change = -need;
  for (const unit of ["gp", "sp", "cp"]) { const n = Math.floor(change / COINS[unit]); left[unit] = (Number(left[unit]) || 0) + n; change -= n * COINS[unit]; }
  return left;
}

/** One order line as a dnd5e item. */
export function itemData(line, order) {
  const [type, subtype] = TYPES[line.kind];
  const [value, denomination] = line.cp % 100 === 0 ? [line.cp / 100, "gp"] : line.cp % 10 === 0 ? [line.cp / 10, "sp"] : [line.cp, "cp"];
  const system = {
    description: { value: `<p>${esc(line.desc || line.name)}</p><p><em>Bought at ${esc(order.shop)}${order.place ? `, ${esc(order.place)}` : ""}.</em></p>`, chat: "" },
    quantity: line.qty, weight: { value: line.weight, units: "lb" }, price: { value, denomination }, identified: true,
  };
  system.type = type === "tool" ? { value: "", baseItem: "" } : { value: subtype };
  if (line.kind === "food" || line.kind === "potion" || line.kind === "trinket") system.uses = { max: "1", spent: 0, recovery: [], autoDestroy: true };
  return { name: line.name, type, img: line.img, system, flags: { waluipedia: { marketItem: line.key, marketShop: order.shop } } };
}

const doneIds = () => { try { return JSON.parse(G().game.settings.get(MODULE_ID, SETTING) || "[]"); } catch { return []; } };
const busy = new Set();

/** The GM's yes. Items first, coins second: a failed create never costs anybody money. */
export async function deliver(order, actor, { free = false } = {}) {
  if (busy.has(order.id) || doneIds().includes(order.id)) throw new Error("this order was already delivered");
  busy.add(order.id);
  try {
    const cost = free ? 0 : totalOf(order);
    const purse = cost ? pay(actor.system?.currency ?? {}, cost) : null;
    if (cost && !purse) throw new Error(`${actor.name} cannot afford ${money(cost)}`);
    const fresh = [], more = [];
    for (const line of order.lines) {
      const data = itemData(line, order);
      const same = [...(actor.items ?? [])].find((i) => i.type === data.type && i.name === data.name && i.flags?.waluipedia?.marketItem === line.key);
      if (same) more.push({ _id: same.id, "system.quantity": (Number(same.system?.quantity) || 0) + line.qty });
      else fresh.push(data);
    }
    // Marked before anything is handed over: a crash mid-way leaves a card to sort out by hand, never a second delivery.
    await G().game.settings.set(MODULE_ID, SETTING, JSON.stringify([...doneIds(), order.id].slice(-500)));
    try {
      if (fresh.length) await actor.createEmbeddedDocuments("Item", fresh);
    } catch (err) {
      await G().game.settings.set(MODULE_ID, SETTING, JSON.stringify(doneIds().filter((x) => x !== order.id)));
      throw err;
    }
    if (more.length) await actor.updateEmbeddedDocuments("Item", more);
    if (purse) await actor.update({ "system.currency": purse });
    return cost;
  } finally { busy.delete(order.id); }
}

export function cardHtml(order) {
  return `<div class="wmi-order"><h3>${esc(order.shop)}</h3>${order.place ? `<p>${esc(order.place)}</p>` : ""}
    <p>Order for <strong>${esc(order.buyer || "an unnamed buyer")}</strong></p>
    <ul>${order.lines.map((l) => `<li>${esc(l.name)} × ${l.qty} <em>(${money(l.cp * l.qty)})</em></li>`).join("")}</ul>
    <p><strong>Total: ${money(totalOf(order))}</strong></p></div>`;
}

/** "chatMessage": returns false (synchronously) to keep the raw code out of chat. */
export function onChatMessage(log, message) {
  if (!String(message ?? "").includes(PREFIX)) return true;
  readOrder(message).then((order) => {
    const g = G();
    const speaker = g.ChatMessage.getSpeaker?.() ?? {};
    return g.ChatMessage.create({ speaker, content: cardHtml(order), flags: { [MODULE_ID]: { order } } });
  }).catch((err) => notify("error", `Market order: ${err.message}`));
  return false;
}

/** Characters the GM may deliver to, likeliest first: buyer's name, then the poster's own. */
export function buyersFor(order, message) {
  const all = [...(G().game.actors ?? [])].filter((a) => a.type === "character");
  const want = order.buyer.toLowerCase();
  const own = message?.speaker?.actor ?? message?.author?.character?.id;
  const rank = (a) => (want && a.name.toLowerCase() === want ? 0 : a.id === own ? 1 : want && a.name.toLowerCase().includes(want) ? 2 : 3);
  return all.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/** "renderChatMessage(HTML)": the GM's controls, or how it ended. */
export function onRenderMessage(message, html) {
  const g = G();
  const flags = message?.flags?.[MODULE_ID];
  const root = html?.querySelector ? html : html?.[0];
  const card = root?.querySelector?.(".wmi-order");
  if (!flags?.order || !card || card.querySelector(".wmi-order-end")) return;
  const end = root.ownerDocument.createElement("div");
  end.className = "wmi-order-end";
  card.appendChild(end);
  if (flags.result) { end.innerHTML = `<p><em>${esc(flags.result)}</em></p>`; return; }
  if (!g.game.user?.isGM) { end.innerHTML = "<p><em>Waiting for the GM.</em></p>"; return; }
  let order;
  try { order = checkOrder(flags.order); } catch (err) { end.textContent = err.message; return; }
  // The visible list came from the poster's client; show the GM what will actually be handed over.
  const shown = root.ownerDocument.createElement("div");
  shown.innerHTML = cardHtml(order);
  shown.firstElementChild.appendChild(end);
  card.replaceWith(shown.firstElementChild);
  end.innerHTML = `<label>Give to <select>${buyersFor(order, message).map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join("")}</select></label>
    <button type="button" data-act="charge">Charge ${money(totalOf(order))} and deliver</button>
    <button type="button" data-act="free">Deliver free</button>
    <button type="button" data-act="no">Decline</button>`;
  end.addEventListener("click", async (ev) => {
    const act = ev.target?.closest?.("button")?.dataset.act;
    if (!act) return;
    ev.preventDefault();
    const finish = (result) => message.update({ [`flags.${MODULE_ID}.result`]: result });
    if (act === "no") return finish("Declined by the GM.");
    const actor = g.game.actors.get(end.querySelector("select").value);
    if (!actor) return notify("warn", "Market order: choose a character first");
    const buttons = end.querySelectorAll("button");
    buttons.forEach((b) => { b.disabled = true; });
    try {
      const paid = await deliver(order, actor, { free: act === "free" });
      await finish(paid ? `Delivered to ${actor.name} for ${money(paid)}.` : `Delivered to ${actor.name}, no charge.`);
    } catch (err) {
      buttons.forEach((b) => { b.disabled = false; });
      notify("error", `Market order: ${err.message}`);
    }
  });
}

export function register() {
  const g = G();
  g.game.settings.register(MODULE_ID, SETTING, { scope: "world", config: false, type: String, default: "[]" });
  g.Hooks.on("chatMessage", onChatMessage);
  // v13 renamed the hook and passes an element; v12 has only the old one.
  const v13 = Number(g.game.release?.generation ?? 13) >= 13;
  g.Hooks.on(v13 ? "renderChatMessageHTML" : "renderChatMessage", onRenderMessage);
}
