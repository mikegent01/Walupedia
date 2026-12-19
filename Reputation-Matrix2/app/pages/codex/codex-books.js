/* Book switcher, "New book" and "Fill with AI" for codex.html.
 *
 * The switcher works everywhere. Creating and filling books need the local
 * server (python3 start.py), which writes the files: its /api/codex/* routes
 * add the books.json entry, theme and outline (drafted by LM Studio, or blank),
 * and run tools/gen-rulebook.py in the background. On the published site
 * those routes don't exist, so the buttons stay hidden.
 *
 * Globals used: CODEX_BOOK, esc().
 */
(function () {
  'use strict';

  const B = { server: null };
  window.CodexBooks = B;
  const $ = id => document.getElementById(id);

  async function status() {
    if (B.server !== null) return B.server;
    if (!/^https?:$/.test(location.protocol) || !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return (B.server = false);
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 1500);
      const r = await fetch('/api/codex/status', { signal: ctl.signal, cache: 'no-store' }); clearTimeout(t);
      B.server = r.ok ? await r.json() : false;
    } catch (e) { B.server = false; }
    return B.server;
  }

  async function post(url, body) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    let j = {}; try { j = await r.json(); } catch (e) { /* not JSON */ }
    if (!r.ok || j.ok === false) throw new Error(j.error || `server answered ${r.status}`);
    return j;
  }

  B.mount = async function (books) {
    const crumb = $('codex-breadcrumb');
    const back = CODEX_BOOK.back || { label: '← Home', href: 'index.html#/home' };
    crumb.innerHTML = `<a href="${esc(back.href)}">${esc(back.label)}</a><span>·</span><a href="index.html#/home">Home</a><span>·</span>
      <label class="book-switch">Book <select id="book-switch" aria-label="Switch book">${books.map(b => `<option value="${esc(b.id)}"${b.id === CODEX_BOOK.id ? ' selected' : ''}>${esc(b.title)}</option>`).join('')}</select></label>
      <button type="button" class="book-new" id="book-new" hidden>＋ New book</button>`;
    $('book-switch').addEventListener('change', e => { location.href = 'codex.html?book=' + encodeURIComponent(e.target.value); });
    const s = await status();
    if (s) { $('book-new').hidden = false; $('book-new').onclick = openNewBook; }
  };

  /* ── New book ─────────────────────────────────────────────────────── */
  function openNewBook() {
    const box = $('form-box'), modal = $('form-modal');
    const lm = B.server && B.server.lm;
    box.innerHTML = `<div class="form-sheet">
      <div class="form-top"><div><div class="form-kicker">Library</div><h2>New rulebook</h2></div><button type="button" class="form-x" data-close-form aria-label="Close">✕</button></div>
      <p class="form-desc">Saved by the running server into <code>books.json</code>, a theme file and an outline. ${lm ? 'LM Studio is on, so it drafts the cover, colours and table of contents from your description and the campaign notes.' : 'LM Studio is off, so you get a blank template to fill in later.'}</p>
      <form id="newbook-form" novalidate>
        <div class="form-field"><label for="nb-title">Title <span class="form-req">*</span></label><input id="nb-title" required placeholder="Iron Legion Field Regulations"></div>
        <div class="form-field"><label for="nb-id">Short id <span class="form-req">*</span></label><input id="nb-id" required pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="iron-legion"><div class="form-help">Lowercase words joined by dashes. Becomes the address: codex.html?book=<i>id</i></div></div>
        <div class="form-field"><label for="nb-short">Abbreviation</label><input id="nb-short" placeholder="I.L.F.R."></div>
        <div class="form-field"><label for="nb-brief">What is this book? <span class="form-req">*</span></label><textarea id="nb-brief" rows="4" required placeholder="The Iron Legion's internal rules: ranks, oaths, discipline, desertion, requisitions, field doctrine…"></textarea><div class="form-help">The AI reads this plus campaign records that match it.</div></div>
        <div class="form-field"><label for="nb-sources">Extra source files (optional)</label><input id="nb-sources" placeholder="Reputation-Matrix2/data/factions/iron-legion-data.js"><div class="form-help">Repo paths, comma-separated.</div></div>
        <label class="form-check"><input type="checkbox" id="nb-blank"${lm ? '' : ' checked disabled'}> Blank template (no AI)</label>
      </form>
      <div class="form-err" id="nb-err" aria-live="polite"></div>
    </div>
    <div class="form-actions"><span class="form-status" id="nb-status"></span><button type="button" class="form-primary" id="nb-go">Create book</button></div>`;
    modal.classList.add('open');
    $('nb-title').addEventListener('input', e => {
      const id = $('nb-id');
      if (!id.dataset.touched) id.value = e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').split('-').slice(0, 3).join('-');
    });
    $('nb-id').addEventListener('input', e => { e.target.dataset.touched = '1'; });
    $('nb-go').onclick = createBook;
    $('nb-title').focus();
  }

  async function createBook() {
    const body = {
      id: $('nb-id').value.trim(), title: $('nb-title').value.trim(), short: $('nb-short').value.trim(),
      brief: $('nb-brief').value.trim(), sources: $('nb-sources').value.split(',').map(s => s.trim()).filter(Boolean), blank: $('nb-blank').checked,
    };
    const err = $('nb-err');
    if (!body.title || !body.brief) { err.textContent = 'Title and description are required.'; return; }
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(body.id)) { err.textContent = 'The id must be lowercase words joined by dashes.'; return; }
    err.textContent = '';
    $('nb-go').disabled = true;
    $('nb-status').textContent = body.blank ? 'Writing files…' : 'LM Studio is drafting the outline — this can take a minute…';
    try {
      const j = await post('/api/codex/new-book', body);
      $('nb-status').textContent = `Created ${(j.files || []).length} files. Opening…`;
      setTimeout(() => { location.href = 'codex.html?book=' + encodeURIComponent(j.book.id || body.id); }, 700);
    } catch (e) {
      err.textContent = e.message; $('nb-go').disabled = false; $('nb-status').textContent = '';
    }
  }

  /* ── Fill with AI (writes reserved sections through the generator) ── */
  B.bookTools = async function (data) {
    const box = $('codex-book-tools'); if (!box) return;
    const reserved = (data.sections || []).filter(s => !(s.body || []).length).length;
    if (!reserved) return;
    const s = await status();
    if (!s) {
      box.innerHTML = `<div class="book-tools">${reserved} sections not written yet. Run <code>python tools/gen-rulebook.py --book ${esc(CODEX_BOOK.id)} --overnight</code> on the PC with LM Studio to write them.</div>`;
      return;
    }
    box.innerHTML = `<div class="book-tools"><b>${reserved} sections not written yet.</b>
      <label>Write <input type="number" id="fill-count" value="${Math.min(reserved, 10)}" min="1" max="${reserved}"> with AI</label>
      <span class="fill-model">model: ${esc(localStorage.getItem('codex-lm-model') || 'first loaded — pick one under ✦ Ask → AI settings')}</span>
      <button type="button" id="fill-go"${s.lm ? '' : ' disabled title="Start LM Studio first"'}>Start</button>
      <span id="fill-state">${s.lm ? '' : 'LM Studio is off.'}</span><pre id="fill-log" hidden></pre></div>`;
    $('fill-go').onclick = async () => {
      $('fill-go').disabled = true;
      try { await post('/api/codex/fill', { book: CODEX_BOOK.id, count: Number($('fill-count').value) || 10, model: localStorage.getItem('codex-lm-model') || '' }); poll(); }
      catch (e) { $('fill-state').textContent = e.message; $('fill-go').disabled = false; }
    };
    poll(true);
  };

  async function poll(once) {
    try {
      const j = await (await fetch('/api/codex/fill?book=' + encodeURIComponent(CODEX_BOOK.id), { cache: 'no-store' })).json();
      const log = $('fill-log');
      if (j.running || j.log_tail) { log.hidden = false; log.textContent = j.log_tail || ''; log.scrollTop = log.scrollHeight; }
      $('fill-state').textContent = j.running ? 'Writing… reload the page to read new sections.' : (j.log_tail ? 'Finished — reload to see the new sections.' : '');
      if (j.running) { $('fill-go').disabled = true; setTimeout(() => poll(), 4000); }
      else if (!once) $('fill-go').disabled = false;
    } catch (e) { /* server gone */ }
  }
})();
