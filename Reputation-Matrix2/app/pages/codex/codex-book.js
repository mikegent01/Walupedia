/* Shared rulebook page (codex.html?book=<id>): loads the book registry, picks
 * the book, applies its theme, and renders the long scroll view. Moved from
 * the inline script of the old mages-code.html; behaviour is the same for the
 * Mages' Guild Codex, but titles, paths, form prefix and storage keys now come
 * from Reputation-Matrix2/data/laws/books.json.
 *
 * Load order: codex-forms.js, codex-search.js, codex-ask.js, codex-books.js,
 * mages-codex-reader.js, then this file.
 */
'use strict';

const REGISTRY_URL = 'Reputation-Matrix2/data/laws/books.json';
let CODEX_BOOK = null;          // the books.json entry being shown
let CODEX_DATA = null;
let CITE_MAP = {};              // cite → {title, brief, part}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function buildCiteMap(sections) {
  const m = {};
  sections.forEach(s => { m[String(s.cite)] = { title: s.title || '', brief: s.brief || '', part: s.part || '' }; });
  return m;
}

// Escape, then link § refs (hover shows the target) and form mentions.
function linkCites(raw) {
  const html = esc(raw).replace(/§\s*(\d+(?:\.\d+)*)/g, (_, num) => {
    const known = Object.prototype.hasOwnProperty.call(CITE_MAP, num);
    const tip = known ? ` title="${esc(CITE_MAP[num].title)}"` : ' title="Not yet filed — reserved"';
    return `<a class="ref${known ? '' : ' unresolved'}" href="#s-${num}" data-cite="${num}"${tip}>§\u202F${num}</a>`;
  });
  return CodexForms.linkify(html);
}

const citeCmp = (a, b) => {
  const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d; }
  return 0;
};

function sectionRefs(section) {
  if (Array.isArray(section.refs) && section.refs.length) return section.refs;
  const cites = new Set();
  (section.body || []).forEach(b => {
    const re = /§\s*(\d+\.\d+(?:\.\d+)?)/g; let m;
    const txt = (b.text || '') + ' ' + (b.heading || '');
    while ((m = re.exec(txt)) !== null) cites.add(m[1]);
  });
  cites.delete(String(section.cite));
  return [...cites].sort(citeCmp);
}

function renderSectionRefs(section) {
  const refs = sectionRefs(section);
  if (!refs.length) return '';
  const pills = refs.map(c => {
    const info = CITE_MAP[c];
    return `<a href="#s-${esc(c)}" data-cite="${esc(c)}"${info ? '' : ' style="opacity:.6;border-style:dashed"'}>${esc(info ? `§ ${c} — ${info.title}` : `§ ${c} — (reserved)`)}</a>`;
  }).join('');
  return `<div class="sec-refs"><div class="sec-refs-title">Cites — this topic → governing rules</div>${pills}</div>`;
}

function attachCiteTips() {
  const tip = document.getElementById('cite-tip');
  if (!tip) return;
  let hideTimer = null;
  document.addEventListener('mouseover', e => {
    const a = e.target.closest('a.ref'); if (!a) return;
    const cite = a.getAttribute('data-cite'); const info = CITE_MAP[cite]; if (!info) return;
    clearTimeout(hideTimer);
    tip.innerHTML = `<div class="tip-cite">§ ${esc(cite)}</div><div class="tip-title">${esc(info.title)}</div>${info.brief ? `<div class="tip-brief">${esc(info.brief.slice(0, 160))}</div>` : ''}`;
    tip.classList.add('show');
    const r = a.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(r.left + r.width / 2 - 180, window.innerWidth - 368)) + 'px';
    tip.style.top = (r.bottom + 10) + 'px';
  });
  document.addEventListener('mouseout', e => { if (e.target.closest('a.ref')) hideTimer = setTimeout(() => tip.classList.remove('show'), 80); });
}

const ROMAN_ORDER = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'];
function romanRank(r) { const i = ROMAN_ORDER.indexOf(String(r).toUpperCase()); return i === -1 ? 99 : i; }

function flash(msg, sub) {
  const tip = document.getElementById('cite-tip'); if (!tip) return;
  tip.innerHTML = `<div class="tip-cite">${esc(msg)}</div>${sub ? `<div class="tip-brief">${esc(sub)}</div>` : ''}`;
  tip.style.left = '50%'; tip.style.top = '20px';
  tip.classList.add('show'); setTimeout(() => tip.classList.remove('show'), 1400);
}

// ── Render ───────────────────────────────────────────────────────────────────

function render(data) {
  CODEX_DATA = data;
  const parts = data.parts || [], sections = data.sections || [], meta = data.meta || {};
  CITE_MAP = buildCiteMap(sections);
  const sortedParts = [...parts].sort((a, b) => romanRank(a.roman) - romanRank(b.roman));
  const byPart = {};
  sections.forEach(s => { (byPart[s.part] = byPart[s.part] || []).push(s); });
  Object.values(byPart).forEach(arr => arr.sort((a, b) => citeCmp(a.cite, b.cite)));
  const firstWritten = sections.find(s => (s.body || []).length);
  CODEX_BOOK.firstCite = firstWritten ? firstWritten.cite : (sections[0] || {}).cite;

  // Sidebar
  let toc = '';
  if (CodexForms.list.length) {
    toc += `<div class="sidebar-part sidebar-forms" data-scroll="forms-registry">📋 Forms — ${CodexForms.list.length}</div>`
      + CodexForms.list.map(f => `<a class="sidebar-sec sidebar-form" href="#form-${esc(f.id)}" data-open-form="${esc(f.id)}" title="${esc(f.title)}">${esc(f.id)} — § ${esc(f.cite)}</a>`).join('');
  }
  sortedParts.forEach(p => {
    const list = byPart[p.id] || [];
    if (!list.length) return;
    toc += `<div class="sidebar-part" data-scroll="part-${esc(p.id)}">Part ${esc(p.roman)}: ${esc(p.title)}</div>`
      + list.map(s => `<a class="sidebar-sec" href="#s-${esc(s.cite)}">§ ${esc(s.cite)} ${esc(s.title)}${(s.body || []).length ? '' : ' · reserved'}</a>`).join('');
  });
  document.getElementById('sidebar-toc').innerHTML = toc || '<div class="status">No sections.</div>';

  // Paper
  let totalWords = 0, totalPages = 0;
  sections.forEach(s => (s.body || []).forEach(b => { totalWords += (b.text || '').split(/\s+/).filter(Boolean).length; totalPages++; }));
  const readMins = Math.max(1, Math.round(totalWords / 200));
  const readTime = readMins >= 60 ? `${Math.floor(readMins / 60)}h ${readMins % 60}m` : `${readMins}m`;
  const written = sections.filter(s => (s.body || []).length).length;
  const examples = (CODEX_BOOK.searchExamples || []).slice(0, 3).map(x => `'${x}'`).join(', ');
  let html = `
    <div class="kicker">${esc(meta.short || CODEX_BOOK.short || '')}</div>
    <h1>${esc(meta.title || CODEX_BOOK.title)}</h1>
    <div class="meta-block">
      ${meta.subtitle ? `<div>${esc(meta.subtitle)}</div>` : ''}
      ${meta.issuer ? `<div>${esc(meta.issuer)}</div>` : ''}
      ${meta.edition ? `<div>${esc(meta.edition)}</div>` : ''}
      <div class="meta-pills">
        <span class="pill">${sections.length} sections</span>
        ${written < sections.length ? `<span class="pill">${written} written</span>` : ''}
        <span class="pill">${totalPages} pages</span>
        <span class="pill">${totalWords.toLocaleString()} words</span>
        <span class="pill">~${readTime} read</span>
        <span class="pill">${sortedParts.filter(p => (byPart[p.id] || []).length).length} parts</span>
      </div>
    </div>
    <div class="qol-bar" id="qol-bar">
      <input type="search" id="codex-search" placeholder="Search or ask — try ${esc(examples || "'permit'")} …" autocomplete="off" aria-label="Search this book" />
      <button type="button" data-ask-open class="qol-ask" title="Ask this book a question in plain words">✦ Ask</button>
      <button onclick="window.print()" title="Print this book">🖨️ Print</button>
      <button onclick="copyCodexLink()" title="Copy link to current section">🔗 Copy link</button>
      <button onclick="toggleCodexFont()" title="Larger text">Aa</button>
      <button onclick="toggleTheme()" title="Toggle paper theme">☼ Theme</button>
      <button onclick="toggleFocus()" title="Distraction-free reading">▣ Focus</button>
      <button onclick="setBookMode(true)" title="Open the page-at-a-time reader">▤ Read book</button>
      <button onclick="jumpRandom()" title="Jump to a written section">↯ Random</button>
    </div>
    <div class="codex-results" id="codex-results" hidden></div>
    <div class="reader-tools"><button onclick="toggleBookmarks()">🔖 Bookmarks <span id="bookmark-count">0</span></button><button onclick="expandAll()">Expand all</button><button onclick="collapseAll()">Collapse all</button><span class="qol-stat" id="qol-stat">${totalWords.toLocaleString()} words · ${totalPages} pages · Shortcuts: / search · a ask · f focus · r random</span></div>
    <div id="bookmark-list" class="bookmark-list"></div>
    <div id="codex-book-tools"></div>
    ${CodexForms.registry()}
  `;

  sortedParts.forEach(p => {
    const list = byPart[p.id] || [];
    if (!list.length) return;
    html += `<h2 class="part-heading" id="part-${esc(p.id)}">Part ${esc(p.roman)}: ${esc(p.title)}</h2>`;
    if (p.blurb) html += `<p class="part-blurb">${esc(p.blurb)}</p>`;
    list.forEach(s => {
      const secWords = (s.body || []).reduce((n, b) => n + (b.text || '').split(/\s+/).filter(Boolean).length, 0);
      html += `<section class="sec" id="s-${esc(s.cite)}" data-words="${secWords}" data-title="${esc((s.title || '').toLowerCase())}">
        <div class="cite-heading">
          <span class="cite-num">§ ${esc(s.cite)}</span>&ensp;${esc(s.title)}
          <button class="copy-cite" onclick="copyCite('${esc(s.cite)}')" title="Copy § ${esc(s.cite)} link">Copy §</button>
          <span class="sec-size">${secWords.toLocaleString()}w · ${(s.body || []).length}p</span>
          <span class="section-actions"><button onclick="toggleSection('${esc(s.cite)}')" title="Collapse section">−</button><button onclick="bookmarkSection('${esc(s.cite)}')" title="Save bookmark">🔖</button></span>
        </div>`;
      html += CodexForms.inline(s.cite);
      if (!(s.body || []).length) {
        html += `<p class="part-blurb">[Reserved — not yet drafted. ${esc(s.brief || '')}]</p>`;
      } else {
        const pages = CodexSearch.pagesOf(s);
        if (pages.length && pages[0].compact) {
          html += `<article class="codex-page"><div class="codex-page-head">${esc(s.title)}</div>`
            + pages.map((pg, i) => `<p id="${CodexSearch.pid(s.cite, i, 0)}"><strong>${esc(pg.heading)}.</strong> ${linkCites(pg.paras[0])}</p>`).join('') + `</article>`;
        } else {
          pages.forEach((pg, i) => {
            html += `<article class="codex-page"><div class="codex-page-head">${pg.letter ? `(${esc(pg.letter)}) ` : ''}${esc(pg.heading)}</div>`
              + pg.paras.map((para, j) => `<p id="${CodexSearch.pid(s.cite, i, j)}">${linkCites(para)}</p>`).join('') + `</article>`;
          });
        }
        html += renderSectionRefs(s);
      }
      html += `</section>`;
    });
  });

  document.getElementById('paper').innerHTML = html;
  CodexReader.build(data, sortedParts, byPart);
  attachCiteTips();
  renderBookmarks();
  if (window.CodexBooks) CodexBooks.bookTools(data);

  // Build the search index after first paint so the page appears at once.
  const startIndex = () => {
    CodexSearch.build(data, CodexForms.list);
    const q = (location.hash.match(/^#search=(.*)$/) || [])[1];
    if (q) { const input = document.getElementById('codex-search'); input.value = decodeURIComponent(q); CodexSearch.show(input.value); }
  };
  (window.requestIdleCallback || (f => setTimeout(f, 50)))(startIndex, { timeout: 1200 });

  handleHash();
  requestAnimationFrame(() => {
    const bar = document.getElementById('read-progress');
    if (!bar) return;
    const onScroll = () => { const h = document.documentElement; const s = h.scrollTop / (h.scrollHeight - h.clientHeight); bar.style.width = (isFinite(s) ? s * 100 : 0) + '%'; };
    document.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  });
}

function handleHash() {
  if (!location.hash) return;
  try {
    const raw = decodeURIComponent(location.hash.slice(1));
    if (raw.startsWith('form-')) CodexForms.open(raw.slice(5));
    else if (!raw.startsWith('search=')) document.getElementById(raw)?.scrollIntoView({ behavior: 'instant' });
  } catch (e) { /* bad hash */ }
}

// ── Reader tools ─────────────────────────────────────────────────────────────

const storeKey = k => `${CODEX_BOOK.storageKey || CODEX_BOOK.id}-${k}`;
function bookmarks() { try { return JSON.parse(localStorage.getItem(storeKey('codex-bookmarks')) || '[]'); } catch (e) { return []; } }
function bookmarkSection(c) {
  let b = bookmarks(); b = b.includes(c) ? b.filter(x => x !== c) : [...b, c];
  localStorage.setItem(storeKey('codex-bookmarks'), JSON.stringify(b));
  renderBookmarks(); document.getElementById('s-' + c)?.classList.toggle('bookmarked', b.includes(c));
}
function renderBookmarks() {
  const b = bookmarks(), box = document.getElementById('bookmark-list'), count = document.getElementById('bookmark-count');
  if (count) count.textContent = b.length;
  if (box) box.innerHTML = b.length ? '<b>Saved sections</b> ' + b.map(c => `<a href="#s-${esc(c)}">§ ${esc(c)}</a>`).join('') : 'No saved sections yet — use 🔖 on any heading.';
  b.forEach(c => document.getElementById('s-' + c)?.classList.add('bookmarked'));
}
function toggleBookmarks() { document.getElementById('bookmark-list')?.classList.toggle('show'); renderBookmarks(); }
function toggleSection(c) { document.getElementById('s-' + c)?.classList.toggle('collapsed'); }
function expandAll() { document.querySelectorAll('.sec').forEach(x => x.classList.remove('collapsed')); }
function collapseAll() { document.querySelectorAll('.sec').forEach(x => x.classList.add('collapsed')); }
function toggleTheme() { document.body.classList.toggle('warm-reader'); localStorage.setItem(storeKey('theme'), document.body.classList.contains('warm-reader') ? 'warm' : 'dark'); }
function toggleFocus() { document.body.classList.toggle('reading-focus'); }
function jumpRandom() { const a = [...document.querySelectorAll('.sec')].filter(x => x.querySelector('.codex-page')); if (a.length) a[Math.floor(Math.random() * a.length)].scrollIntoView({ behavior: 'smooth', block: 'center' }); }
function copyCite(cite) {
  const url = location.origin + location.pathname + location.search + '#s-' + cite;
  navigator.clipboard?.writeText(url).then(() => flash('Copied § ' + cite, url)).catch(() => prompt('Copy link:', url));
}
function copyCodexLink() {
  const url = location.origin + location.pathname + location.search + (location.hash || '');
  navigator.clipboard?.writeText(url).then(() => flash('Link copied')).catch(() => prompt('Copy link:', url));
}
let codexLarge = false;
function toggleCodexFont() {
  codexLarge = !codexLarge;
  const p = document.querySelector('.paper'); p.style.fontSize = codexLarge ? '18px' : ''; p.style.lineHeight = codexLarge ? '1.85' : '';
}

document.addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (e.key === '/') { e.preventDefault(); document.getElementById('codex-search')?.focus(); }
  else if (k === 'a') { e.preventDefault(); CodexAsk.open(); }
  else if (k === 'f') toggleFocus();
  else if (k === 'r') jumpRandom();
});
document.addEventListener('click', e => {
  const s = e.target.closest('[data-scroll]');
  if (s) document.getElementById(s.dataset.scroll)?.scrollIntoView({ behavior: 'smooth' });
});
window.addEventListener('hashchange', () => { if (location.hash.startsWith('#form-')) handleHash(); });

// ── Boot ─────────────────────────────────────────────────────────────────────

function bootError(msg) {
  document.getElementById('paper').innerHTML = `<div class="error">⚠ ${msg}</div>`;
  document.getElementById('sidebar-toc').innerHTML = '<div class="status" style="color:#f87171">Load failed</div>';
}

async function boot() {
  let registry;
  try {
    const r = await fetch(REGISTRY_URL, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    registry = await r.json();
  } catch (e) {
    return bootError(`Could not load the book list (<code>${esc(REGISTRY_URL)}</code>): ${esc(e.message)}.<br>Open this page through <code>python3 start.py</code>, not as a file.`);
  }
  const books = registry.books || [];
  const want = new URLSearchParams(location.search).get('book') || (registry.meta || {}).default || (books[0] || {}).id;
  CODEX_BOOK = books.find(b => b.id === want);
  if (!CODEX_BOOK) return bootError(`No book called <code>${esc(want)}</code>. Books: ${books.map(b => `<a href="codex.html?book=${esc(b.id)}">${esc(b.title)}</a>`).join(' · ')}`);
  window.CODEX_BOOK = CODEX_BOOK;

  document.title = CODEX_BOOK.tabTitle || CODEX_BOOK.title;
  if (CODEX_BOOK.theme) document.getElementById('codex-theme').href = CODEX_BOOK.theme;
  if (localStorage.getItem(storeKey('theme')) === 'warm') document.body.classList.add('warm-reader');
  document.getElementById('sidebar-title').textContent = `${CODEX_BOOK.short || CODEX_BOOK.title} Contents`;
  document.getElementById('codex-reader-book-title').textContent = CODEX_BOOK.title;
  document.getElementById('codex-reader-subtitle').textContent = (CODEX_BOOK.cover || {}).volume || CODEX_BOOK.short || '';
  if (window.CodexBooks) CodexBooks.mount(books);

  const [data, forms] = await Promise.all([
    fetch(CODEX_BOOK.data, { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).catch(() => null),
    CODEX_BOOK.forms ? fetch(CODEX_BOOK.forms, { cache: 'no-cache' }).then(r => (r.ok ? r.json() : { forms: [] })).catch(() => ({ forms: [] })) : { forms: [] },
  ]);
  CodexForms.load((forms && forms.forms) || [], CODEX_BOOK.formPrefix);
  if (!data) {
    return bootError(`<b>${esc(CODEX_BOOK.title)}</b> has no pages yet (<code>${esc(CODEX_BOOK.data)}</code> is missing).<br><br>`
      + `Create it with <code>python tools/gen-rulebook.py --book ${esc(CODEX_BOOK.id)} --init</code>, then fill it with `
      + `<code>python tools/gen-rulebook.py --book ${esc(CODEX_BOOK.id)} --overnight</code>.`);
  }
  render(data);
}

boot();
