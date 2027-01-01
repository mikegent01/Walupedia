/**
 * The two market windows: the GM's market maker, and the market square players
 * walk around in. Trading itself happens in Item Piles' own window.
 */
const HERE = new URL(import.meta.url);
const [stalls, money, { THEMES, money: coinsText }] = await Promise.all(
  ["./market-stalls.js", "./market-money.js", "./market-core.js"].map((f) => import(new URL(f + HERE.search, HERE).href)));
const { MODULE_ID, loadMarket, rollMarket, rollStall, addStall, whyNot, createMarket, markets, marketById, stallsOf, goodsOf, purseCp, restock, reroll, placeStalls, removeMarket, restoreMarket } = stalls;
export const { snapshotMarkets } = stalls;
const { esc, notify, loadCoins, openExchange } = money;
const G = () => globalThis;
const SOCKET = `module.${MODULE_ID}`;
const label = (tag) => THEMES.find((t) => t.tag === tag)?.label ?? tag;
const fail = (err) => { console.error(`[${MODULE_ID}] market`, err); notify("error", `Market: ${err.message}`); };
const confirm = (title, text) => G().foundry.applications.api.DialogV2.confirm({ window: { title }, content: `<p>${esc(text)}</p>`, rejectClose: false });

/* ------------------------------------------------------ the market maker */

const tally = (list) => (list.length ? `${list.length} ${list.length === 1 ? "stall" : "stalls"}, ${list.reduce((n, x) => n + x.lines.length, 0)} goods` : "Nothing rolled yet");

export function makerHtml(s) {
  const problem = s.problem ? `<p class="wmi-problem">${esc(s.problem)}</p>` : "";
  const open = s.markets.length ? `<fieldset class="wmi-open"><legend>Open markets</legend>${s.markets.map((m) => `<button type="button" data-action="visit" data-id="${esc(m.id)}">${esc(m.name)}</button>`).join("")}</fieldset>` : "";
  const lost = s.saved?.length ? `<fieldset class="wmi-open"><legend>Saved by the sync, not in this world</legend>${s.saved.map((m, i) => `<button type="button" data-action="restore" data-i="${i}">Bring back ${esc(m.name)}</button>`).join("")}</fieldset>` : "";
  const field = (name, text, value, extra = "") => `<label>${text} <input ${extra.includes("type=") ? "" : 'type="text"'} name="${name}" value="${esc(value)}" ${extra}></label>`;
  return `<div class="wmi-maker">${problem}${open}${lost}
    <div class="wmi-fields">${field("name", "Market name", s.name, 'placeholder="Midlands Market"')}${field("place", "Place", s.place, 'placeholder="Optional"')}${field("count", "Stalls", s.count, 'type="number" min="1" step="1"')}
      <label>Local coin <select name="coin"><option value="">None, only gold</option>${s.coins.map((c) => `<option value="${esc(c.id)}" ${c.id === s.coin ? "selected" : ""}>${esc(c.name)} (${coinsText(c.cp)})</option>`).join("")}</select></label></div>
    <fieldset class="wmi-kinds"><legend>Kinds of goods (none ticked means all of them)</legend>${THEMES.map((t) => `<label><input type="checkbox" name="tag" value="${t.tag}" ${s.tags.includes(t.tag) ? "checked" : ""}> ${esc(t.label)}</label>`).join("")}</fieldset>
    <div class="wmi-bar"><label><input type="checkbox" name="changer" ${s.changer ? "checked" : ""}> Include a money changer</label>
      <button type="button" data-action="roll">${s.stalls.length ? "Roll all again" : "Roll stalls"}</button><button type="button" data-action="add">Add one stall</button></div>
    <div class="wmi-cards">${s.stalls.map(cardHtml).join("")}</div>
    <div class="wmi-bar wmi-foot"><span>${tally(s.stalls)}</span>
      <button type="button" class="wmi-create" data-action="create" ${s.stalls.length && !s.problem && !s.busy ? "" : "disabled"}>${s.busy ? "Creating…" : "Create market"}</button></div></div>`;
}

/** The copy tools/sheets-suite.py publishes into Data; no file just means nothing was saved yet. */
export async function savedMarkets() {
  const setting = (key, fallback) => { try { return G().game.settings.get(MODULE_ID, key) || fallback; } catch { return fallback; } };
  try {
    const res = await fetch(`${setting("syncPacketDir", "npc/waluipedia")}/${setting("syncWorld", "midlands")}/markets.json?t=${Date.now()}`);
    const here = new Set(markets().map((f) => f.name.toLowerCase()));
    return res.ok ? (await res.json()).markets.filter((m) => !here.has(m.name.toLowerCase())) : [];
  } catch { return []; }
}

function cardHtml(s, i) {
  const num = (name, text, value, min) => `<label>${text} <input type="number" data-stall="${i}" data-key="${name}" value="${value}" min="${min}" step="1"></label>`;
  const shown = s.lines.slice(0, 8);
  return `<section class="wmi-card" style="--awning:${esc(s.color)}"><input type="text" class="wmi-name" data-stall="${i}" data-key="name" value="${esc(s.name)}" aria-label="Stall name">
    <select data-stall="${i}" data-key="tag" aria-label="Kind of goods">${THEMES.map((t) => `<option value="${t.tag}" ${t.tag === s.tag ? "selected" : ""}>${esc(t.label)}</option>`).join("")}</select>
    <div class="wmi-nums">${num("count", "Goods", s.lines.length, 1)}${num("markup", "Price %", Math.round(s.markup * 100), 1)}${num("maxCp", "Dearest (gp)", s.maxCp / 100, 1)}${num("purse", "Money (gp)", Math.round(s.purse / 100), 0)}</div>
    <p class="wmi-goods">${shown.map((l) => `<img src="${esc(l.item.img)}" alt="${esc(l.item.name)}" title="${esc(l.item.name)}">`).join("")}${s.lines.length > shown.length ? `<span>+${s.lines.length - shown.length}</span>` : ""}</p>
    ${s.added ? `<p class="wmi-note">${s.added} of these are borrowed from other kinds of goods.</p>` : ""}${s.short ? `<p class="wmi-note">Only ${s.lines.length} goods fit under that price.</p>` : ""}
    <div class="wmi-bar"><button type="button" data-action="reroll" data-i="${i}">Reroll</button><button type="button" data-action="drop" data-i="${i}">Remove</button></div></section>`;
}

/** One edited number or name on a card. Stock is only picked again when what fits has changed. */
export function editStall(catalog, stall, key, value, rng = Math.random) {
  const n = Number(value);
  if (key === "name") return { ...stall, name: String(value).trim() || stall.name };
  if (key === "markup") return n > 0 ? { ...stall, markup: n / 100 } : stall;
  if (key === "purse") return n >= 0 ? { ...stall, purse: Math.round(n * 100) } : stall;
  const count = key === "count" ? Math.floor(n) : stall.lines.length, maxCp = key === "maxCp" ? Math.round(n * 100) : stall.maxCp;
  if (!(count >= 1) || !(maxCp >= 1)) return stall;
  const next = rollStall(catalog, { tag: key === "tag" ? value : stall.tag, count, maxCp, markup: stall.markup, purse: stall.purse, keeper: stall.keeper, color: stall.color, name: key === "tag" ? undefined : stall.name, rng });
  return { ...next, short: next.lines.length < count };
}

/* ------------------------------------------------------ the market square */

/** What the square shows, from the documents as they are now. */
export function squareView(id) {
  const folder = marketById(id);
  if (!folder) return null;
  const about = folder.flags[MODULE_ID].market;
  return {
    id, name: folder.name, place: about.place ?? "", changer: !!about.changer, gm: !!G().game.user?.isGM,
    booths: stallsOf(id).map((a) => {
      const goods = goodsOf(a);
      const closed = a.flags?.["item-piles"]?.data?.openTimes?.status === "closed";
      const state = closed ? "Closed" : !goods.length ? "Sold out" : purseCp(a.system.currency) <= 0 ? "Not buying" : "";
      const f = a.flags[MODULE_ID].stall;
      return { id: a.id, name: a.name, img: a.img, keeper: f.keeper, kind: label(f.tag), color: f.color, state, shut: closed || !goods.length, count: goods.length, goods: goods.slice(0, 6).map((i) => ({ name: i.name, img: i.img })) };
    }),
  };
}

const boothHtml = (b, gm) => `<li class="wmi-booth ${b.shut ? "wmi-shut" : ""}" style="--awning:${esc(b.color)}">
    <button type="button" class="wmi-stand" data-action="${b.changer ? "changer" : "shop"}" data-id="${esc(b.id ?? "")}">
      <span class="wmi-awning"></span>
      <span class="wmi-inside"><i class="wmi-lantern"></i>${b.img ? `<img class="wmi-keeper" src="${esc(b.img)}" alt="">` : ""}${b.state ? `<b class="wmi-state">${esc(b.state)}</b>` : ""}</span>
      <span class="wmi-counter">${b.goods.map((g) => `<img src="${esc(g.img)}" alt="" title="${esc(g.name)}">`).join("")}</span>
      <span class="wmi-sign"><strong>${esc(b.name)}</strong><small>${esc(b.sub ?? `${b.kind}, ${b.count} ${b.count === 1 ? "item" : "items"}`)}</small></span>
    </button>${gm && b.id ? `<div class="wmi-keep"><button type="button" data-action="restock" data-id="${esc(b.id)}">Restock</button><button type="button" data-action="renew" data-id="${esc(b.id)}">Reroll</button></div>` : ""}</li>`;

export function squareHtml(v, coins = []) {
  if (!v) return '<div class="wmi-square"><p class="wmi-gone">This market has packed up.</p></div>';
  const changer = v.changer ? [{ changer: true, name: "Money Changer", sub: "Swap any coin for another", color: "#9a6412", state: "", goods: coins.slice(0, 6), img: "" }] : [];
  return `<div class="wmi-square"><header><h2>${esc(v.name)}</h2>${v.place ? `<p>${esc(v.place)}</p>` : ""}</header>
    <ul class="wmi-booths">${[...v.booths, ...changer].map((b) => boothHtml(b, v.gm)).join("")}</ul>
    ${v.gm ? `<footer class="wmi-bar"><button type="button" data-action="show">Show to players</button><button type="button" data-action="post">Post in chat</button><button type="button" data-action="place">Place stalls on this scene</button><button type="button" data-action="remove">Remove market</button></footer>` : ""}</div>`;
}

/** Who is shopping: the token you have selected, else your own character. */
export function shopper() {
  const g = G();
  const token = g.canvas?.tokens?.controlled?.find((t) => t.actor?.isOwner && !t.actor.flags?.[MODULE_ID]?.stall)?.actor;
  return token ?? g.game.user.character ?? null;
}

/** Item Piles opens a shop at layer 100, behind any window opened since: lift it once it is drawn. */
export async function liftShop(stall, tries = 100) {
  const g = G();
  for (let i = 0; i < tries; i++) {
    const app = Object.values(g.ui?.windows ?? {}).find((w) => w.merchant?.id === stall.id);
    const el = app?.element?.[0];
    if (app?.rendered && el) {
      const z = ++g.foundry.applications.api.ApplicationV2._maxZ;
      app.position.zIndex = z;
      el.style.zIndex = z;
      g.ui.activeWindow = app;
      return app;
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  return null;
}

/** Opens a stall's shop. Item Piles' own promise lasts until the shop is CLOSED, so nothing may wait for it. */
export function visit(actorId) {
  const g = G();
  const stall = g.game.actors.get(actorId);
  if (!stall) return notify("warn", "That stall has packed up.");
  const problem = whyNot();
  if (problem) return notify("error", problem);
  const who = shopper();
  if (!who && g.game.user.isGM) notify("info", "Select a character's token first to buy or sell as them.");
  Promise.resolve(g.game.itempiles.API.renderItemPileInterface(stall, who ? { inspectingTarget: who } : { useDefaultCharacter: true })).catch(fail);
  return liftShop(stall);
}

export const postCard = (folder) => G().ChatMessage.create({ content: `<div class="wmi-market"><h3>${esc(folder.name)}</h3>${folder.flags[MODULE_ID].market.place ? `<p>${esc(folder.flags[MODULE_ID].market.place)}</p>` : ""}</div>`, flags: { [MODULE_ID]: { visit: folder.id } } });

/** "renderChatMessage(HTML)": the card's one button. */
export function onRenderCard(message, html) {
  const id = message?.flags?.[MODULE_ID]?.visit;
  const root = html?.querySelector ? html : html?.[0];
  const card = root?.querySelector?.(".wmi-market");
  if (!id || !card || card.querySelector("button")) return;
  const button = root.ownerDocument.createElement("button");
  button.type = "button";
  button.textContent = "Visit market";
  button.addEventListener("click", (ev) => { ev.preventDefault(); openSquare(String(id)); });
  card.appendChild(button);
}

/* ------------------------------------------------------ Foundry windows */

let kinds = null;
const open = new Map();
let maker = null;

function windows() {
  if (kinds) return kinds;
  const { ApplicationV2 } = G().foundry.applications.api;
  /** Every button carries data-action; `acts` answers it. A slow action cannot be started twice. */
  class Pane extends ApplicationV2 {
    async _renderHTML() { return this.html(); }
    _replaceHTML(result, content) { content.innerHTML = result; }
    async run(name, target) {
      if (!this.acts[name] || this.running) return;
      this.running = true;
      try { await this.acts[name].call(this, target.dataset); } catch (err) { fail(err); } finally { this.running = false; }
    }
    _onClickAction(event, target) { this.run(target.dataset.action, target); }
  }

  class Maker extends Pane {
    static DEFAULT_OPTIONS = { id: "wmi-market-maker", classes: ["wmi-window"], window: { title: "Markets", icon: "fas fa-store", resizable: true }, position: { width: 860, height: 720 } };
    draft = { name: "", place: "", count: 8, tags: [], coin: "", changer: true, stalls: [], busy: false };
    async _renderHTML() {
      this.data ??= await loadMarket();
      this.saved = await savedMarkets();
      return makerHtml({ ...this.draft, saved: this.saved, coins: this.data.coins, problem: whyNot(), markets: markets() });
    }
    async _onFirstRender(...args) {
      await super._onFirstRender(...args);
      this.element.addEventListener("change", (ev) => this.changed(ev.target));
    }
    changed(el) {
      const s = this.draft, { stall, key } = el.dataset;
      if (stall !== undefined) {
        s.stalls[stall] = editStall(this.data.catalog, s.stalls[stall], key, el.value);
        // Only this card is redrawn: a full redraw on blur would swallow the click that caused it.
        el.closest(".wmi-card").outerHTML = cardHtml(s.stalls[stall], stall);
        this.element.querySelector(".wmi-foot span").textContent = tally(s.stalls);
        return;
      }
      if (el.name === "tag") s.tags = [...this.element.querySelectorAll('[name="tag"]:checked')].map((x) => x.value);
      else if (el.name === "changer") s.changer = el.checked;
      else if (el.name === "count") s.count = Math.max(1, Math.floor(Number(el.value)) || 1);
      else if (el.name in s) s[el.name] = el.value;
    }
    acts = {
      visit: ({ id }) => openSquare(id),
      async restore({ i }) { const folder = await restoreMarket(this.saved[i], this.data.catalog, this.data.coins); await this.render(); openSquare(folder.id); },
      roll() { this.draft.stalls = rollMarket(this.data.catalog, this.draft); return this.render(); },
      add() { this.draft.stalls.push(addStall(this.data.catalog, this.draft.stalls, { tag: this.draft.tags.length ? this.draft.tags[Math.floor(Math.random() * this.draft.tags.length)] : undefined })); return this.render(); },
      reroll({ i }) { const s = this.draft.stalls[i]; this.draft.stalls[i] = rollStall(this.data.catalog, { tag: s.tag, keeper: s.keeper, name: s.name, color: s.color }); return this.render(); },
      drop({ i }) { this.draft.stalls.splice(i, 1); return this.render(); },
      async create() {
        const s = this.draft;
        s.busy = true; await this.render();
        try {
          const folder = await createMarket({ ...s, coin: this.data.coins.find((c) => c.id === s.coin) ?? null });
          Object.assign(s, { name: "", place: "", stalls: [] });
          await postCard(folder);
          openSquare(folder.id);
        } finally { s.busy = false; await this.render(); }
      },
    };
  }

  class Square extends Pane {
    static DEFAULT_OPTIONS = { classes: ["wmi-window", "wmi-square-window"], window: { title: "Market", icon: "fas fa-store", resizable: true }, position: { width: 960, height: 700 } };
    constructor(market) { super({ id: `wmi-square-${market}` }); this.market = market; }
    get title() { return marketById(this.market)?.name ?? "Market"; }
    async _renderHTML() { return squareHtml(squareView(this.market), await loadCoins()); }
    _onClose(...args) { super._onClose(...args); open.delete(this.market); }
    acts = {
      shop: ({ id }) => visit(id),
      changer() { Promise.resolve(openExchange(shopper())).catch(fail); }, // open until closed: not awaited
      async restock({ id }) { const n = await restock(G().game.actors.get(id), (await loadMarket()).catalog); notify("info", n ? "Restocked." : "The shelves were already full."); },
      async renew({ id }) {
        const actor = G().game.actors.get(id);
        if (await confirm("Reroll stall", `Give ${actor.name} new goods, prices and money? Everything on its shelves goes, including anything players sold to it.`)) await reroll(actor, (await loadMarket()).catalog);
      },
      show() { G().game.socket.emit(SOCKET, { show: this.market }); notify("info", "The market is open on your players' screens."); },
      post() { return postCard(marketById(this.market)); },
      async place() { const n = await placeStalls(this.market); notify("info", n ? `Placed ${n} stalls.` : "Every stall is already on this scene."); },
      async remove() {
        const folder = marketById(this.market), n = stallsOf(this.market).length;
        if (!await confirm("Remove market", `Remove ${folder.name} for good? This deletes its ${n} stalls, everything in them, and their tokens on every scene.`)) return;
        await removeMarket(this.market);
        await this.close();
        maker?.rendered && maker.render();
      },
    };
  }
  return (kinds = { Maker, Square });
}

export function openMaker() { maker ??= new (windows().Maker)(); return maker.render({ force: true }); }
export function openSquare(id) {
  if (!marketById(id)) return notify("warn", "That market has packed up.");
  if (!open.has(id)) open.set(id, new (windows().Square)(id));
  return open.get(id).render({ force: true });
}

/** Stock, money or a stall changed: redraw any square that shows it, once things settle. */
let timer = null;
const redraw = new Set();
export function onStallChange(doc) {
  const id = (doc?.documentName === "Item" ? doc.parent : doc)?.flags?.[MODULE_ID]?.stall?.market;
  if (!id || !open.has(id)) return;
  redraw.add(id);
  clearTimeout(timer);
  timer = setTimeout(() => { for (const m of redraw) { const app = open.get(m); if (app?.rendered) app.render(); } redraw.clear(); }, 200);
}

function onDirectory(app, html) {
  const root = html?.querySelector ? html : html?.[0];
  const header = root?.querySelector?.(".header-actions, .action-buttons, .directory-header");
  if (!G().game.user?.isGM || !header || root.querySelector(".wmi-markets")) return;
  const button = root.ownerDocument.createElement("button");
  button.type = "button";
  button.className = "wmi-markets";
  button.innerHTML = '<i class="fas fa-store"></i> Markets';
  button.addEventListener("click", () => openMaker());
  header.appendChild(button);
}

export function register() {
  const g = G();
  const link = Object.assign(g.document.createElement("link"), { rel: "stylesheet", href: new URL(`../styles/market.css${HERE.search}`, HERE).href });
  g.document.head.appendChild(link);
  money.register();
  const v13 = Number(g.game.release?.generation ?? 13) >= 13;
  g.Hooks.on(v13 ? "renderChatMessageHTML" : "renderChatMessage", onRenderCard);
  g.Hooks.on("renderActorDirectory", onDirectory);
  for (const hook of ["updateActor", "createActor", "deleteActor", "createItem", "updateItem", "deleteItem"]) g.Hooks.on(hook, onStallChange);
  const listen = () => g.game.socket?.on(SOCKET, (data) => { if (typeof data?.show === "string" && marketById(data.show)) openSquare(data.show); });
  // this file arrives by dynamic import, possibly after the world was drawn
  if (g.game.ready) { listen(); g.ui?.actors?.render?.(); } else g.Hooks.once("ready", listen);
}
