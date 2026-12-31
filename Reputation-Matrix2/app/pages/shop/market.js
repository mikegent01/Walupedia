/** The storefront a shared link opens (market.html#WSHOP1.…). */
import { COLORS, MAX_QTY, SHOP_PREFIX, decodeShop, describe, encodeOrder, loadCatalog, money } from './market-core.js';

const root = document.getElementById('stall');
const dialog = document.getElementById('basket');
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BUYER_KEY = 'waluipedia.market.buyer';
const remember = (v) => { try { localStorage.setItem(BUYER_KEY, v); } catch { /* private window */ } };
const recall = () => { try { return localStorage.getItem(BUYER_KEY) || ''; } catch { return ''; } };

let shop = null;
let basket = new Map(); // line index -> quantity
const total = () => [...basket].reduce((n, [i, q]) => n + shop.lines[i].cp * q, 0);
const count = () => [...basket.values()].reduce((n, q) => n + q, 0);

const stepper = (i) => {
  const q = basket.get(i) || 0, max = shop.lines[i].max || MAX_QTY, name = esc(shop.lines[i].name);
  return q
    ? `<span class="stepper"><button type="button" data-less="${i}" aria-label="One fewer ${name}">−</button><b>${q}</b><button type="button" data-more="${i}" aria-label="One more ${name}" ${q >= max ? 'disabled' : ''}>+</button></span>`
    : `<button type="button" class="add" data-more="${i}" aria-label="Add ${name} to basket">Add</button>`;
};

function render() {
  document.title = shop.name;
  document.documentElement.style.setProperty('--awning', COLORS[shop.color]);
  root.innerHTML = `
    <header class="front card"><div class="awning"></div><div class="sign">
      <h1>${esc(shop.name)}</h1>
      ${shop.place ? `<p class="place">${esc(shop.place)}</p>` : ''}
      ${shop.tagline ? `<p class="tagline">${esc(shop.tagline)}</p>` : ''}
      ${shop.keeper ? `<p class="keeper">Kept by ${esc(shop.keeper)}</p>` : ''}
    </div></header>
    ${shop.missing ? `<p class="wnote">${shop.missing} item${shop.missing > 1 ? 's are' : ' is'} no longer in stock.</p>` : ''}
    <ul class="goods">${shop.lines.map((l, i) => `
      <li class="good"><span class="pic" aria-hidden="true">${esc(l.emoji)}</span>
        <div class="about"><h2>${esc(l.name)}</h2>
          <p class="desc" data-desc="${i}">${l.desc ? esc(l.desc) : l.src ? `<button type="button" class="link" data-ask="${i}">What is it?</button>` : ''}</p>
          ${l.max ? `<p class="limit">Limit ${l.max} each</p>` : ''}</div>
        <div class="buy"><span class="price">${money(l.cp)}</span><span data-step="${i}">${stepper(i)}</span></div></li>`).join('')}</ul>
    ${shop.lines.length ? '' : '<p class="empty">The stall is bare today.</p>'}
    <div class="till" id="till" hidden></div>`;
  till();
}

function till() {
  const bar = document.getElementById('till');
  bar.hidden = !count();
  bar.innerHTML = `<span><b>${count()}</b> in basket · <b>${money(total())}</b></span><button type="button" class="primary" data-open>Check out</button>`;
}

function change(i, by) {
  const q = Math.min(shop.lines[i].max || MAX_QTY, Math.max(0, (basket.get(i) || 0) + by));
  if (q) basket.set(i, q); else basket.delete(i);
  const slot = root.querySelector(`[data-step="${i}"]`);
  slot.innerHTML = stepper(i);
  slot.querySelector(`[data-${by > 0 ? 'more' : 'less'}]:not(:disabled), button`)?.focus({ preventScroll: true });
  till();
}

function openBasket() {
  dialog.innerHTML = `<form method="dialog" id="checkout">
    <h2 id="basketTitle">Your basket</h2>
    <table>${[...basket].map(([i, q]) => `<tr><td>${esc(shop.lines[i].emoji)} ${esc(shop.lines[i].name)}</td><td>× ${q}</td><td>${money(shop.lines[i].cp * q)}</td></tr>`).join('')}
      <tr class="sum"><td>Total</td><td></td><td>${money(total())}</td></tr></table>
    <label>Character buying this<input id="buyer" required maxlength="60" autocomplete="off" value="${esc(recall())}"></label>
    <p class="row"><button type="button" data-close>Keep browsing</button><button type="submit" class="primary">Get order code</button></p></form>`;
  dialog.showModal();
}

async function checkOut(button) {
  const buyer = dialog.querySelector('#buyer').value.trim();
  if (!buyer) { dialog.querySelector('#buyer').focus(); return; }
  button.disabled = true;
  remember(buyer);
  const entries = [...basket].map(([i, qty]) => ({ line: shop.lines[i], qty }));
  await Promise.all(entries.map(({ line }) => describe(line).catch(() => ''))); // a missing blurb never blocks a sale
  const id = [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const code = await encodeOrder({ id, shop, buyer, entries });
  dialog.innerHTML = `<h2 id="basketTitle">Order ready</h2>
    <p>Paste this code into the Foundry chat. Nothing is charged until the GM approves it there.</p>
    <textarea id="code" readonly rows="5" aria-label="Order code">${code}</textarea>
    <p class="row"><button type="button" data-done>Start a new basket</button><button type="button" class="primary" data-copy>Copy code</button></p>`;
}

async function copy(button) {
  const box = dialog.querySelector('#code');
  try { await navigator.clipboard.writeText(box.value); button.textContent = 'Copied'; }
  catch { box.select(); button.textContent = 'Press Ctrl+C'; }
}

root.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.more) change(Number(b.dataset.more), 1);
  else if (b.dataset.less) change(Number(b.dataset.less), -1);
  else if ('open' in b.dataset) openBasket();
  else if (b.dataset.ask) {
    const slot = b.parentElement;
    b.disabled = true;
    const text = await describe(shop.lines[Number(b.dataset.ask)]).catch(() => '');
    slot.textContent = text || 'The seller shrugs.';
  }
});
dialog.addEventListener('submit', (e) => { e.preventDefault(); checkOut(e.submitter ?? dialog.querySelector('[type=submit]')).catch((err) => { dialog.close(); fail(err); }); });
dialog.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if ('close' in b.dataset) dialog.close();
  if ('done' in b.dataset) { basket = new Map(); dialog.close(); render(); }
  if ('copy' in b.dataset) copy(b);
});

function fail(err) {
  console.error(err);
  root.innerHTML = '<div class="empty"><h1>This stall could not be opened</h1><p>The link may have been cut short when it was sent. Ask for it again and copy the whole thing.</p></div>';
}

async function start() {
  const hash = decodeURIComponent(location.hash);
  if (!hash.includes(SHOP_PREFIX)) {
    root.innerHTML = '<div class="empty"><h1>No stall here</h1><p>Market stalls open from a link. Ask your GM for one.</p></div>';
    return;
  }
  try { basket = new Map(); shop = await decodeShop(hash, loadCatalog); render(); } catch (err) { fail(err); }
}
addEventListener('hashchange', start);
start();
