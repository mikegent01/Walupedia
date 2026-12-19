/* Forms for the shared rulebook page (codex.html).
 *
 * A book's forms file ({meta, forms:[{id, cite, title, status, fee, authority,
 * description, instructions, fields:[{name,label,type,required,options,help}]}]})
 * becomes: a pill under its §, a searchable registry, and a form view that
 * checks fields as you type, keeps a draft in this browser, and prints a
 * stamped copy. Nothing is sent anywhere: a "filed" form is stored locally.
 *
 * Globals used: CODEX_BOOK (codex-book.js), esc().
 */
(function () {
  'use strict';

  const Forms = {
    map: {},        // id and its spellings → form
    byCite: {},     // cite → [forms]
    list: [],       // unique forms, cite order
    prefix: 'MG',
  };
  window.CodexForms = Forms;

  const key = (kind, fid) => `codex-${kind}:${(window.CODEX_BOOK && CODEX_BOOK.storageKey) || 'book'}:${fid || ''}`;
  const readJSON = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || '') ?? d; } catch (e) { return d; } };
  const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full or blocked */ } };
  const citeSort = (a, b) => String(a.cite).localeCompare(String(b.cite), undefined, { numeric: true });

  /* "MG-400A" → also "400A", "400-A", "Form 400-A" so any phrasing resolves. */
  Forms.load = function (forms, prefix) {
    Forms.prefix = prefix || 'MG';
    Forms.map = {}; Forms.byCite = {};
    const seen = new Map();
    (forms || []).forEach(f => {
      if (!f || !f.id) return;
      seen.set(f.id, f);
      const bare = f.id.replace(/^[A-Z]+-/, '');
      const hy = bare.replace(/^(\d+)([A-Z])$/, '$1-$2');
      [f.id, bare, hy, 'Form ' + bare, 'Form ' + hy].forEach(k => { Forms.map[k] = f; });
      if (f.cite) (Forms.byCite[String(f.cite)] = Forms.byCite[String(f.cite)] || []).push(f);
    });
    Forms.list = [...seen.values()].sort(citeSort);
  };

  Forms.resolve = function (raw) {
    const id = String(raw || '').trim();
    return Forms.map[id] || Forms.map[`${Forms.prefix}-${id}`] || null;
  };

  /* Turn "Form IL-300A", "IL-300-A", "Form 300-A" (inside this book) into links. */
  Forms.linkify = function (escaped) {
    const p = Forms.prefix.replace(/[^A-Z]/g, '');
    const re = new RegExp(`\\b(?:Form\\s+)?${p}-?(\\d+)-?([A-Z])\\b|\\bForm\\s+(\\d+)-([A-Z])\\b`, 'g');
    return escaped.replace(re, (m, d1, l1, d2, l2) => {
      const digits = d1 || d2, letter = l1 || l2;
      const fid = `${Forms.prefix}-${digits}${letter}`;
      const f = Forms.map[fid];
      const tip = f ? `${esc(f.title)} — click to open the form` : 'Form not yet drawn up';
      return `<a class="form-ref${f ? '' : ' unresolved'}" href="#form-${fid}" data-form="${fid}" title="${tip}">Form ${digits}-${letter}</a>`;
    });
  };

  const drafts = fid => readJSON(key('form-draft', fid), null);
  const filings = () => readJSON(key('form-filed'), []);
  Forms.hasDraft = fid => !!drafts(fid);

  /* ── Inline card under a § ─────────────────────────────────────────── */
  Forms.inline = function (cite) {
    const list = Forms.byCite[String(cite)] || [];
    return list.map(f => {
      const req = (f.fields || []).filter(x => x.required).length;
      return `<div class="form-inline" id="form-inline-${esc(f.id)}">
        <div class="form-inline-head"><b>📋 Form ${esc(f.id)} — ${esc(f.title)}</b>
          <button type="button" data-open-form="${esc(f.id)}">${Forms.hasDraft(f.id) ? 'Continue draft →' : 'Fill in →'}</button></div>
        <div class="form-inline-desc">${esc(f.description || '')}</div>
        <div class="form-inline-meta">Fee: ${esc(f.fee || '—')} · Signed by: ${esc(f.authority || '—')} · ${(f.fields || []).length} fields, ${req} required</div>
      </div>`;
    }).join('');
  };

  /* ── Registry (searchable list) ───────────────────────────────────── */
  Forms.registry = function () {
    if (!Forms.list.length) return '';
    const filed = filings();
    return `<section class="card forms-registry" id="forms-registry">
      <div class="forms-registry-head">
        <h2>📋 Forms — ${Forms.list.length}</h2>
        <input type="search" id="forms-filter" placeholder="Find a form — what are you trying to do?" aria-label="Find a form">
      </div>
      <div class="forms-grid" id="forms-grid">${Forms.list.map(cardHtml).join('')}</div>
      ${filed.length ? `<details class="forms-filed"><summary>My filed forms (${filed.length}) — kept in this browser</summary>${filed.slice().reverse().map(x =>
        `<div>${esc(x.filedAt.slice(0, 16).replace('T', ' '))} · <a href="#form-${esc(x.id)}" data-open-form="${esc(x.id)}">${esc(x.id)}</a> — ${esc(x.title)} · ref ${esc(x.ref)}</div>`).join('')}</details>` : ''}
    </section>`;
  };

  function cardHtml(f) {
    const hay = [f.id, f.title, f.description, f.cite, f.authority, (f.fields || []).map(x => x.label).join(' ')].join(' ').toLowerCase();
    return `<a class="forms-card" href="#form-${esc(f.id)}" data-open-form="${esc(f.id)}" data-hay="${esc(hay)}">
      <span><b>${esc(f.id)}</b> — ${esc(f.title)}<small>§ ${esc(f.cite)} · ${esc(f.status || 'active')} · ${esc(f.fee || 'no fee')}</small></span>
      ${Forms.hasDraft(f.id) ? '<span class="forms-badge">draft</span>' : '<span class="forms-open">fill in →</span>'}</a>`;
  }

  function filterRegistry(q) {
    const words = String(q || '').toLowerCase().split(/\s+/).filter(w => w.length > 2);
    document.querySelectorAll('#forms-grid .forms-card').forEach(c => {
      const hay = c.dataset.hay || '';
      c.hidden = words.length > 0 && !words.some(w => hay.includes(w.replace(/(ing|s)$/, '')));
    });
  }

  /* ── Form view ────────────────────────────────────────────────────── */
  function fieldHtml(fd, i, val) {
    const id = 'ff-' + i;
    const v = val !== undefined ? val : (fd.value ?? '');
    const common = `id="${id}" data-fname="${esc(fd.name)}"${fd.required ? ' required' : ''}`;
    let control;
    if (fd.type === 'textarea') control = `<textarea ${common} rows="3">${esc(v)}</textarea>`;
    else if (fd.type === 'select') control = `<select ${common}><option value="">— choose —</option>${(fd.options || []).map(o => `<option${String(o) === String(v) ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    else if (fd.type === 'checkbox') control = `<label class="form-check"><input type="checkbox" ${common}${v === true ? ' checked' : ''}> ${esc(fd.help || 'Yes')}</label>`;
    else control = `<input type="${fd.type === 'number' || fd.type === 'date' ? fd.type : 'text'}" ${common} value="${esc(v)}">`;
    const help = fd.help && fd.type !== 'checkbox' ? `<div class="form-help">${esc(fd.help)}</div>` : '';
    return `<div class="form-field" data-field="${i}"><label for="${id}">${esc(fd.label || fd.name)}${fd.required ? ' <span class="form-req">*</span>' : ''}</label>${control}${help}<div class="form-err" aria-live="polite"></div></div>`;
  }

  function readValues(f) {
    const out = {};
    (f.fields || []).forEach((fd, i) => {
      const el = document.getElementById('ff-' + i); if (!el) return;
      out[fd.name] = fd.type === 'checkbox' ? el.checked : fd.type === 'number' && el.value !== '' ? Number(el.value) : el.value;
    });
    return out;
  }

  function problems(f, values) {
    const errs = {};
    (f.fields || []).forEach((fd, i) => {
      const v = values[fd.name];
      if (fd.required && (v === '' || v === undefined || v === false)) errs[i] = fd.type === 'checkbox' ? 'Must be ticked to file.' : 'Required.';
      else if (fd.type === 'number' && v !== '' && v !== undefined && !Number.isFinite(v)) errs[i] = 'Must be a number.';
    });
    return errs;
  }

  function refresh(f) {
    const values = readValues(f);
    const errs = problems(f, values);
    document.querySelectorAll('#form-box .form-field').forEach(row => {
      const i = row.dataset.field, touched = row.classList.contains('touched');
      row.classList.toggle('bad', touched && !!errs[i]);
      row.querySelector('.form-err').textContent = touched ? (errs[i] || '') : '';
    });
    const req = (f.fields || []).filter(x => x.required).length;
    const left = Object.keys(errs).length;
    const stat = document.getElementById('form-status');
    if (stat) stat.textContent = left ? `${req - left} of ${req} required fields done` : 'Ready to file';
    const btn = document.getElementById('form-file');
    if (btn) btn.disabled = left > 0;
    return { values, errs };
  }

  Forms.open = function (raw) {
    const f = Forms.resolve(raw);
    const box = document.getElementById('form-box'), modal = document.getElementById('form-modal');
    if (!f || !box || !modal) return false;
    const draft = drafts(f.id) || {};
    box.innerHTML = `<div class="form-sheet" id="form-sheet">
      <div class="form-top"><div><div class="form-kicker">${esc(CODEX_BOOK.short || '')} · Form ${esc(f.id)}</div><h2>${esc(f.title)}</h2></div>
        <button type="button" class="form-x" data-close-form aria-label="Close form">✕</button></div>
      <div class="form-meta">Under <a href="#s-${esc(f.cite)}" data-close-form>§ ${esc(f.cite)}</a> · ${esc(f.status || 'active')} · Fee: ${esc(f.fee || '—')} · Signed by: ${esc(f.authority || '—')}</div>
      ${f.description ? `<p class="form-desc">${esc(f.description)}</p>` : ''}
      ${f.instructions ? `<p class="form-instr"><b>How to file:</b> ${esc(f.instructions)}</p>` : ''}
      <form id="form-fields" autocomplete="off" novalidate>${(f.fields || []).map((fd, i) => fieldHtml(fd, i, draft[fd.name])).join('') || '<em>No fields drawn up for this form yet.</em>'}</form>
      <div class="form-stamp" id="form-stamp" hidden></div>
    </div>
    <div class="form-actions">
      <span id="form-status" class="form-status"></span>
      <button type="button" id="form-file" class="form-primary">File (stamp it)</button>
      <button type="button" id="form-print">🖨 Print</button>
      <button type="button" id="form-copy">Copy as text</button>
      <button type="button" id="form-clear">Clear</button>
    </div>
    <div class="form-saved" id="form-saved">${Object.keys(draft).length ? 'Draft restored from this browser.' : 'Drafts save automatically in this browser.'}</div>`;
    modal.classList.add('open');
    modal.dataset.form = f.id;
    const form = document.getElementById('form-fields');
    const save = () => { writeJSON(key('form-draft', f.id), readValues(f)); document.getElementById('form-saved').textContent = 'Draft saved ' + new Date().toLocaleTimeString(); };
    form.addEventListener('input', e => { e.target.closest('.form-field')?.classList.add('touched'); refresh(f); save(); });
    form.addEventListener('change', e => { e.target.closest('.form-field')?.classList.add('touched'); refresh(f); save(); });
    document.getElementById('form-file').onclick = () => fileForm(f);
    document.getElementById('form-print').onclick = () => { form.querySelectorAll('.form-field').forEach(r => r.classList.add('touched')); refresh(f); document.body.classList.add('printing-form'); window.print(); };
    document.getElementById('form-copy').onclick = () => copyText(f);
    document.getElementById('form-clear').onclick = () => { localStorage.removeItem(key('form-draft', f.id)); Forms.open(f.id); };
    refresh(f);
    if (location.hash !== '#form-' + f.id) history.pushState(null, '', '#form-' + f.id);
    return true;
  };

  function fileForm(f) {
    const { values, errs } = refresh(f);
    if (Object.keys(errs).length) {
      document.querySelectorAll('#form-box .form-field').forEach(r => r.classList.add('touched'));
      refresh(f); return;
    }
    const ref = `${f.id}/${Date.now().toString(36).toUpperCase().slice(-5)}`;
    const entry = { id: f.id, title: f.title, cite: f.cite, ref, filedAt: new Date().toISOString(), values };
    writeJSON(key('form-filed'), [...filings(), entry].slice(-50));
    localStorage.removeItem(key('form-draft', f.id));
    const stamp = document.getElementById('form-stamp');
    stamp.hidden = false;
    stamp.innerHTML = `RECEIVED<small>${esc(f.authority || CODEX_BOOK.title)}<br>${esc(entry.filedAt.slice(0, 10))} · ref ${esc(ref)}</small>`;
    document.getElementById('form-saved').textContent = 'Filed and stamped. Kept under "My filed forms" in this browser — print it for the table.';
  }

  function copyText(f) {
    const v = readValues(f);
    const lines = [`${CODEX_BOOK.short || ''} Form ${f.id} — ${f.title} (§ ${f.cite})`, ''];
    (f.fields || []).forEach(fd => lines.push(`${fd.label || fd.name}: ${v[fd.name] === true ? 'Yes' : v[fd.name] === false ? 'No' : (v[fd.name] || '—')}`));
    navigator.clipboard?.writeText(lines.join('\n')).then(() => { document.getElementById('form-saved').textContent = 'Copied — paste it into chat or a note.'; });
  }

  Forms.close = function () {
    const m = document.getElementById('form-modal');
    if (m) m.classList.remove('open');
    if (location.hash.startsWith('#form-')) history.replaceState(null, '', location.pathname + location.search);
  };

  /* ── Events (delegated, so content rendered later just works) ─────── */
  document.addEventListener('click', e => {
    const open = e.target.closest('[data-open-form], a.form-ref[data-form]');
    if (open) { e.preventDefault(); Forms.open(open.dataset.openForm || open.dataset.form); return; }
    if (e.target.closest('[data-close-form]') || e.target.id === 'form-modal') Forms.close();
  });
  document.addEventListener('input', e => { if (e.target.id === 'forms-filter') filterRegistry(e.target.value); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') Forms.close(); });
  window.addEventListener('afterprint', () => document.body.classList.remove('printing-form'));
})();
