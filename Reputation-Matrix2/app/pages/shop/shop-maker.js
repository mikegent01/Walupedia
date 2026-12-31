/** The GM's side: name a shop, let it stock itself, adjust, copy the link. */
import { COLORS, KINDS, MAX_ITEMS, THEMES, aiPrompt, candidates, chooseStock, customLine, decodeShop, encodeShop, loadCatalog, money, readAi, stockLine } from './market-core.js';

const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PUBLIC_SITE = 'https://mikegent01.github.io/Walupedia/';
const SAVED = 'waluipedia.customShops';
const SITE = 'waluipedia.customShops.site';
const HERE = new URL('../../../../', import.meta.url).href;
const isLocal = /^(localhost|127\.|10\.|192\.168\.|100\.|\[::1\])/.test(location.hostname);
const LM_BRIDGE = `http://${location.hostname || '127.0.0.1'}:8787/api/roleplay`;
const setup = $('setup');
let shop = null, code = '', edit = 0;

$('themes').innerHTML = THEMES.map((t) => `<label><input type="checkbox" name="tag" value="${t.tag}">${esc(t.label)}</label>`).join('');
$('colors').innerHTML = COLORS.map((c, i) => `<label><input type="radio" name="color" value="${i}" aria-label="Colour ${i + 1}"><span class="swatch" style="background:${c}"></span></label>`).join('');
$('custom').elements.kind.innerHTML = KINDS.map((k) => `<option>${k}</option>`).join('');
$('site').value = localStorage.getItem(SITE) || (isLocal ? PUBLIC_SITE : HERE);
const say = (text) => { $('status').textContent = text; };
const saved = () => { try { return JSON.parse(localStorage.getItem(SAVED)) || []; } catch { return []; } };

function options() {
  const f = setup.elements;
  return {
    text: `${f.name.value} ${f.notes.value}`, notes: f.notes.value.trim(), place: f.place.value,
    tags: [...setup.querySelectorAll('[name=tag]:checked')].map((x) => x.value),
    count: Math.min(MAX_ITEMS, Math.max(1, Math.round(Number(f.count.value)) || 30)), markup: Math.max(0.01, Number(f.markup.value) || 1),
    maxCp: (Number(f.maxgp.value) || 500) * 100, warehouse: f.warehouse.checked,
  };
}

async function askModel(catalog, opts) {
  const pool = candidates(catalog, opts);
  let res;
  try {
    res = await fetch(LM_BRIDGE, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(aiPrompt(shop, opts, pool)) });
  } catch { throw new Error('the LM Studio bridge is not running (start.py --workflow)'); }
  const doc = await res.json();
  if (/could not reach the model/.test(doc.error)) throw new Error('LM Studio is not running or has no model loaded');
  if (!res.ok || doc.error) throw new Error(doc.error || `bridge answered ${res.status}`);
  return readAi(doc.text, catalog, opts);
}

setup.addEventListener('submit', async (e) => {
  e.preventDefault();
  const buttons = setup.querySelectorAll('button');
  const ai = e.submitter?.value === 'ai';
  const opts = options();
  buttons.forEach((b) => { b.disabled = true; });
  shop = { name: setup.elements.name.value.trim(), place: setup.elements.place.value.trim(), keeper: shop?.keeper || '', tagline: shop?.tagline || '', color: shop?.color || 0, lines: [] };
  try {
    say(ai ? 'LM Studio is choosing the stock…' : 'Choosing the stock…');
    const catalog = await loadCatalog();
    let note = '';
    if (ai) {
      try {
        const got = await askModel(catalog, opts);
        Object.assign(shop, { lines: got.lines, tagline: got.tagline || shop.tagline, keeper: got.keeper || shop.keeper });
        note = `LM Studio stocked ${got.lines.length} items.`;
      } catch (err) { note = `Stocked without AI: ${err.message}.`; }
    }
    if (!shop.lines.length) shop.lines = chooseStock(catalog, opts).map((x) => stockLine(x, opts.markup));
    say(note || `Stocked ${shop.lines.length} items.`);
    draw();
  } catch (err) { say(`Could not load the catalogue: ${err.message}`); } finally { buttons.forEach((b) => { b.disabled = false; }); }
});

function draw() {
  for (const id of ['share', 'look', 'goods']) $(id).hidden = false;
  $('keeper').value = shop.keeper; $('tagline').value = shop.tagline;
  $('colors').querySelector(`[value="${shop.color}"]`).checked = true;
  $('goodsTitle').textContent = `Stock (${shop.lines.length})`;
  $('rows').innerHTML = shop.lines.map((l, i) => `<tr><td>${esc(l.emoji)} ${esc(l.name)}</td>
    <td data-label="Price (gp)"><input type="number" min="0" step="0.01" value="${l.cp / 100}" data-price="${i}" aria-label="Price of ${esc(l.name)} in gp"></td>
    <td data-label="Limit per order"><input type="number" min="0" max="99" value="${l.max || ''}" placeholder="none" data-max="${i}" aria-label="Limit for ${esc(l.name)}"></td>
    <td><button type="button" data-drop="${i}" aria-label="Remove ${esc(l.name)}">Remove</button></td></tr>`).join('');
  relink();
}

async function relink() {
  const turn = ++edit;
  const next = await encodeShop(shop);
  if (turn !== edit) return; // a newer edit is already encoding
  code = next;
  const link = `${$('site').value.replace(/\/*$/, '/')}market.html#${code}`;
  $('link').value = link;
  $('linknote').textContent = link.length > 1900 ? `${link.length} characters: too long for one Discord message. Remove some items to shorten it.` : `${link.length} characters. The link holds this exact stock, so copy it again after any change.`;
}

$('rows').addEventListener('input', (e) => {
  const { price, max } = e.target.dataset;
  if (price !== undefined) shop.lines[price].cp = Math.max(0, Math.round((Number(e.target.value) || 0) * 100));
  if (max !== undefined) shop.lines[max].max = Math.min(99, Math.max(0, Math.round(Number(e.target.value) || 0)));
  relink();
});
$('rows').addEventListener('click', (e) => {
  const at = e.target.closest('[data-drop]')?.dataset.drop;
  if (at !== undefined) { shop.lines.splice(Number(at), 1); draw(); }
});
$('keeper').addEventListener('input', (e) => { shop.keeper = e.target.value; relink(); });
$('tagline').addEventListener('input', (e) => { shop.tagline = e.target.value; relink(); });
$('colors').addEventListener('change', (e) => { shop.color = Number(e.target.value); relink(); });
for (const key of ['name', 'place']) setup.elements[key].addEventListener('input', (e) => { if (shop) { shop[key] = e.target.value; relink(); } });
$('site').addEventListener('input', (e) => { localStorage.setItem(SITE, e.target.value); if (shop) relink(); });

function addLine(line) {
  if (shop.lines.length >= MAX_ITEMS) { say(`A shop holds at most ${MAX_ITEMS} items.`); return; }
  shop.lines.unshift(line);
  draw();
}
$('itemSearch').addEventListener('input', async (e) => {
  const q = e.target.value.trim().toLowerCase();
  const { list } = await loadCatalog();
  if (q !== $('itemSearch').value.trim().toLowerCase()) return;
  const hits = q.length < 2 ? [] : list.filter((x) => x.name.toLowerCase().includes(q)).slice(0, 12);
  $('hits').innerHTML = hits.map((x) => `<li><span>${esc(x.emoji)} ${esc(x.name)} · ${money(x.cp)}</span><button type="button" data-add="${esc(x.ref)}">Add</button></li>`).join('');
});
$('hits').addEventListener('click', async (e) => {
  const ref = e.target.closest('[data-add]')?.dataset.add;
  if (ref) addLine(stockLine((await loadCatalog()).byRef.get(ref), options().markup));
});
$('custom').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target.elements;
  addLine(customLine({ name: f.name.value, emoji: f.emoji.value, cp: Number(f.gp.value) * 100, kind: f.kind.value, desc: f.desc.value }));
  e.target.reset();
});

/* Copying or previewing also saves, so a shop that was sent out can always be reopened. */
function keep() {
  const rest = saved().filter((s) => s.name !== shop.name || s.place !== shop.place);
  localStorage.setItem(SAVED, JSON.stringify([{ name: shop.name, place: shop.place, code }, ...rest].slice(0, 50)));
  drawSaved();
}
$('copy').addEventListener('click', async () => {
  await relink();
  keep();
  try { await navigator.clipboard.writeText($('link').value); $('copy').textContent = 'Copied'; } catch { $('link').select(); $('copy').textContent = 'Press Ctrl+C'; }
  setTimeout(() => { $('copy').textContent = 'Copy link'; }, 1800);
});
$('open').addEventListener('click', () => { keep(); window.open(`${HERE}market.html#${code}`, '_blank'); });

function drawSaved() {
  $('saved').innerHTML = saved().map((s, i) => `<li><span>${esc(s.name)}${s.place ? ` · ${esc(s.place)}` : ''}</span><span class="row"><button type="button" data-load="${i}">Open</button><button type="button" data-forget="${i}">Forget</button></span></li>`).join('') || '<li>Shops you copy a link for are kept here.</li>';
}
$('saved').addEventListener('click', async (e) => {
  const { load, forget } = e.target.closest('button')?.dataset ?? {};
  const list = saved();
  if (forget !== undefined) { list.splice(Number(forget), 1); localStorage.setItem(SAVED, JSON.stringify(list)); drawSaved(); }
  if (load !== undefined) {
    try {
      shop = await decodeShop(list[Number(load)].code, loadCatalog);
      setup.elements.name.value = shop.name; setup.elements.place.value = shop.place;
      say(''); draw(); scrollTo(0, 0);
    } catch { say('That saved shop could not be read.'); }
  }
});
drawSaved();
