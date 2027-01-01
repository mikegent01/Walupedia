/**
 * Special coins (ducats, mora, soul coins …) at the table.
 *
 * A special coin is a loot item with flags.waluipedia.coin, never a new row in
 * system.currency: dnd5e's own "convert" button would melt those into gold.
 *   - the character sheet shows the ones a character holds under the usual coins
 *   - Item Piles counts them as money, so shops show them and never buy them as loot
 *   - the money changer swaps any coin for any other at the site's rates, plus a fee
 */
const HERE = new URL(import.meta.url);
const MODULE_ID = "waluipedia-mass-import";
export const FEE = 0.05;
const G = () => globalThis;
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const notify = (kind, msg) => G().ui?.notifications?.[kind]?.(msg);

const loaded = {};
export const load = (file) => (loaded[file] ??= fetch(new URL(`../data/${file}`, HERE)).then((r) => { if (!r.ok) throw new Error(`${file}: ${r.status}`); return r.json(); })
  .catch((err) => { delete loaded[file]; throw err; }));
export const loadCoins = () => load("market-coins.json");

const priceOf = (cp) => (cp % 100 === 0 ? { value: cp / 100, denomination: "gp" } : cp % 10 === 0 ? { value: cp / 10, denomination: "sp" } : { value: cp, denomination: "cp" });

export function coinItem(coin, qty = 1) {
  return {
    name: coin.name, type: "loot", img: coin.img,
    system: { description: { value: `<p>${esc(coin.desc)}</p>`, chat: "" }, quantity: qty, weight: { value: 0.02, units: "lb" }, price: priceOf(coin.cp), identified: true, type: { value: "treasure" } },
    flags: { waluipedia: { coin: coin.id } },
  };
}
export const coinCurrency = (coin) => ({ type: "item", name: coin.name, img: coin.img, abbreviation: `{#} ${coin.name}`, data: { item: coinItem(coin) } });

/**
 * A price in local coin, or null when the thing is cheaper than half a coin:
 * rounding that would charge far too much or nothing. `secondary` keeps Item
 * Piles from converting it at a gold rate the coin does not have there.
 */
export function coinPrice(cp, markup, coin) {
  const n = (cp * markup) / coin.cp;
  if (n < 0.5) return null;
  return { ...coinCurrency(coin), secondary: true, quantity: Math.max(1, Math.round(n)), fixed: true, percent: false };
}

/** Tell Item Piles about the coins, keeping any other special currency the GM set up. GM only; true when it changed something. */
export async function teachItemPiles(coins) {
  const g = G();
  const API = g.game?.itempiles?.API;
  if (!g.game?.user?.isGM || !API?.setSecondaryCurrencies || !API.CURRENCIES?.length) return false;
  const have = API.SECONDARY_CURRENCIES ?? [];
  const same = (c) => have.some((h) => h.name === c.name && h.img === c.img && h.data?.item?.flags?.waluipedia?.coin === c.id && h.data.item.system?.price?.value === priceOf(c.cp).value);
  if (coins.every(same)) return false;
  const ours = new Set(coins.map((c) => c.name));
  await API.setSecondaryCurrencies([...have.filter((h) => !ours.has(h.name) && !h.data?.item?.flags?.waluipedia?.coin), ...coins.map(coinCurrency)]);
  return true;
}

/* --------------------------------------------------- what somebody holds */

export const heldCoins = (actor) => [...(actor?.items ?? [])].filter((i) => i.flags?.waluipedia?.coin);
/** The ordinary coins, in the same shape as the special ones. */
export const NATIVE = [
  { id: "pp", name: "Platinum", cp: 1000, native: true }, { id: "gp", name: "Gold", cp: 100, native: true }, { id: "ep", name: "Electrum", cp: 50, native: true },
  { id: "sp", name: "Silver", cp: 10, native: true }, { id: "cp", name: "Copper", cp: 1, native: true },
];
export const holds = (actor, coin) => (coin.native ? Number(actor.system?.currency?.[coin.id]) || 0
  : heldCoins(actor).filter((i) => i.flags.waluipedia.coin === coin.id).reduce((n, i) => n + (Number(i.system?.quantity) || 0), 0));

/** Change how many of a coin an actor has. */
export async function giveCoins(actor, coin, delta) {
  if (!delta) return;
  if (coin.native) { await actor.update({ [`system.currency.${coin.id}`]: Math.max(0, holds(actor, coin) + delta) }); return; }
  const stacks = heldCoins(actor).filter((i) => i.flags.waluipedia.coin === coin.id);
  if (delta > 0) {
    if (stacks.length) await actor.updateEmbeddedDocuments("Item", [{ _id: stacks[0].id, "system.quantity": (Number(stacks[0].system.quantity) || 0) + delta }]);
    else await actor.createEmbeddedDocuments("Item", [coinItem(coin, delta)]);
    return;
  }
  let left = -delta;
  const gone = [], change = [];
  for (const s of stacks) {
    if (left <= 0) break;
    const n = Number(s.system.quantity) || 0, take = Math.min(n, left);
    left -= take;
    if (take === n) gone.push(s.id); else change.push({ _id: s.id, "system.quantity": n - take });
  }
  if (change.length) await actor.updateEmbeddedDocuments("Item", change);
  if (gone.length) await actor.deleteEmbeddedDocuments("Item", gone);
}

/* ------------------------------------------------------ the money changer */

/** What `qty` of a coin costs in another, fee included, rounded up in the changer's favour. */
export const quote = (want, qty, pay) => Math.ceil(Number(((qty * want.cp * (1 + FEE)) / pay.cp).toFixed(6)));

const busy = new Set();
/** The new coins first, the payment second: a failure in between never costs the player. */
export async function exchange(actor, want, qty, pay) {
  if (!Number.isInteger(qty) || qty < 1) throw new Error("choose how many coins you want");
  if (want.id === pay.id) throw new Error("that is the same coin");
  if (busy.has(actor.id)) throw new Error("one swap at a time");
  busy.add(actor.id);
  try {
    const cost = quote(want, qty, pay);
    if (holds(actor, pay) < cost) throw new Error(`${actor.name} has ${holds(actor, pay)} ${pay.name}, and this costs ${cost}`);
    await giveCoins(actor, want, qty);
    await giveCoins(actor, pay, -cost);
    return cost;
  } finally { busy.delete(actor.id); }
}

export function exchangeHtml(actor, coins) {
  const all = [...NATIVE, ...coins];
  const mine = all.filter((c) => holds(actor, c) > 0);
  const option = (c, label) => `<option value="${esc(c.id)}">${esc(label)}</option>`;
  return `<div class="wmi-exchange"><p>Trading for <strong>${esc(actor.name)}</strong>. The changer keeps ${FEE * 100}%.</p>
    <label>I want <input type="number" name="qty" value="10" min="1" step="1"> <select name="want">${coins.map((c) => option(c, c.name)).join("")}${NATIVE.map((c) => option(c, c.name)).join("")}</select></label>
    <label>and I pay with <select name="pay">${mine.map((c) => option(c, `${c.name} (you have ${holds(actor, c)})`)).join("")}</select></label>
    <output class="wmi-quote"></output></div>`;
}
/** The line under the form, and whether the swap can go ahead. */
export function quoteText(actor, want, qty, pay) {
  if (!want || !pay) return [`${actor.name} has no coins to trade.`, false];
  if (!Number.isInteger(qty) || qty < 1) return ["Choose how many coins you want.", false];
  if (want.id === pay.id) return ["That is the same coin.", false];
  const cost = quote(want, qty, pay);
  return holds(actor, pay) >= cost ? [`You pay ${cost} ${pay.name}.`, true] : [`That costs ${cost} ${pay.name}: too much.`, false];
}

export async function openExchange(actor) {
  if (!actor) return notify("warn", "Select a character's token first to change money for them.");
  const coins = await loadCoins();
  const all = [...NATIVE, ...coins];
  const read = (root) => {
    const v = (n) => root.querySelector(`[name="${n}"]`)?.value;
    return [all.find((c) => c.id === v("want")), Math.floor(Number(v("qty"))), all.find((c) => c.id === v("pay"))];
  };
  return G().foundry.applications.api.DialogV2.wait({
    window: { title: "Money changer" }, position: { width: 420 }, content: exchangeHtml(actor, coins), rejectClose: false,
    render: (event, dialog) => {
      const root = dialog.element ?? dialog;
      const show = () => { const [text, ok] = quoteText(actor, ...read(root)); root.querySelector(".wmi-quote").textContent = text; const b = root.querySelector('[data-action="swap"]'); if (b) b.disabled = !ok; };
      root.addEventListener("input", show);
      show();
    },
    buttons: [
      { action: "swap", label: "Change money", default: true, callback: async (event, button) => {
        const [want, qty, pay] = read(button.form ?? button.closest("dialog, .application"));
        try { const cost = await exchange(actor, want, qty, pay); notify("info", `${actor.name}: ${cost} ${pay.name} for ${qty} ${want.name}.`); } catch (err) { notify("error", `Money changer: ${err.message}`); }
      } },
      { action: "cancel", label: "Cancel" },
    ],
  });
}

/* --------------------------------------------------- the character sheet */

/** "+5", "-3" or "12" typed over a count, the way dnd5e's own coin boxes read it. */
export function typedCount(text, now) {
  const m = String(text).trim().match(/^([+\-=]?)\s*(\d+)$/);
  if (!m) return now;
  const n = Number(m[2]);
  return Math.max(0, m[1] === "+" ? now + n : m[1] === "-" ? now - n : n);
}

/** "renderActorSheetV2": a second row of coin boxes, styled by dnd5e's own `section.currency`. */
export function onRenderSheet(app, html) {
  const root = html?.querySelector ? html : html?.[0];
  const actor = app?.actor ?? app?.document;
  const row = root?.querySelector?.("section.currency:not(.wmi-coins)");
  root?.querySelectorAll?.(".wmi-coins").forEach((el) => el.remove());
  if (!row || !actor?.items) return;
  const held = heldCoins(actor);
  const canEdit = actor.isOwner && app.isEditable !== false;
  if (!held.length && !canEdit) return;
  const doc = root.ownerDocument;
  const extra = doc.createElement("section");
  extra.className = "currency wmi-coins";
  for (const item of held) {
    const label = doc.createElement("label");
    label.setAttribute("aria-label", item.name);
    label.dataset.tooltip = item.name;
    const icon = doc.createElement("i");
    icon.className = "currency";
    icon.style.backgroundImage = `url("${String(item.img).replace(/["\\\n]/g, "")}")`;
    const input = doc.createElement("input");
    Object.assign(input, { type: "text", className: "uninput always-interactive", value: item.system.quantity, inputMode: "numeric", readOnly: !canEdit });
    // No name, and the event stops here: the sheet's own form must not try to save it.
    input.addEventListener("change", async (ev) => {
      ev.stopPropagation();
      const now = Number(item.system.quantity) || 0;
      const next = typedCount(input.value, now);
      input.value = next;
      if (next === 0) await item.delete(); else if (next !== now) await item.update({ "system.quantity": next });
    });
    label.append(icon, input);
    extra.append(label);
  }
  if (canEdit) {
    const add = doc.createElement("button");
    Object.assign(add, { type: "button", className: "wmi-coin-add always-interactive", textContent: held.length ? "+" : "+ Other coins" });
    add.setAttribute("aria-label", "Add other coins");
    add.addEventListener("click", (ev) => { ev.preventDefault(); addCoins(actor); });
    extra.append(add);
  }
  row.after(extra);
}

export async function addCoins(actor) {
  const coins = await loadCoins();
  const content = `<div class="wmi-exchange"><label>Coin <select name="coin">${coins.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("")}</select></label><label>How many <input type="number" name="qty" value="10" min="1" step="1"></label></div>`;
  return G().foundry.applications.api.DialogV2.wait({
    window: { title: `Coins for ${actor.name}` }, content, rejectClose: false,
    buttons: [{ action: "add", label: "Add coins", default: true, callback: async (event, button) => {
      const root = button.form ?? button.closest("dialog, .application");
      const coin = coins.find((c) => c.id === root.querySelector('[name="coin"]').value);
      const qty = Math.floor(Number(root.querySelector('[name="qty"]').value));
      if (coin && qty > 0) await giveCoins(actor, coin, qty);
    } }, { action: "cancel", label: "Cancel" }],
  });
}

export function register() {
  const g = G();
  g.Hooks.on("renderActorSheetV2", (app, html) => { try { onRenderSheet(app, html); } catch (err) { console.error(`[${MODULE_ID}] coins on the sheet`, err); } });
  const teach = () => loadCoins().then(teachItemPiles).catch((err) => console.error(`[${MODULE_ID}] coins for Item Piles`, err));
  if (g.game.ready) teach(); else g.Hooks.once("ready", teach);
}
