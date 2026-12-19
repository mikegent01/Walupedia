/* Answer search for the shared rulebook page (codex.html).
 *
 * Ranks individual paragraphs (not whole sections) with BM25, then rewards
 * paragraphs that cover every idea in the question, hit the section title, or
 * contain the exact phrase. Question words ("what's the procedure for…") are
 * dropped and a few legal synonyms are added, so a plain question works.
 * Forms are indexed too. Runs entirely in the browser: no server needed.
 *
 * CodexSearch.pagesOf(section) is also what codex-book.js renders from, so a
 * result's paragraph id (p-<cite>-<page>-<para>) always exists on the page.
 */
(function () {
  'use strict';

  const STOP = new Set(('a an and are as at be been being but by can could do does did doing for from had has have how i if in into is it its '
    + 'me my of on or our should so than that the their them then there these they this those to under up was we were what whats when where '
    + 'which while who whom why will with would you your about any anyone someone something tell explain need needs want get gets got allowed '
    + 'rule rules section sections say says said there happen happens one also may shall must per such each other').split(' '));

  // Plain-language words → the words a statute book actually uses. Weighted
  // lower than the reader's own words, so they widen recall without taking over.
  const SYN = {
    procedure: ['process', 'filing', 'application', 'apply', 'steps', 'submit'],
    process: ['procedure', 'filing', 'steps'],
    apply: ['application', 'petition', 'filing', 'permit'],
    permit: ['license', 'licence', 'permission', 'authorization', 'approval'],
    license: ['licence', 'permit', 'licensure'],
    punish: ['penalty', 'sanction', 'fine', 'discipline', 'censure'],
    punishment: ['penalty', 'sanction', 'fine', 'discipline'],
    penalty: ['fine', 'sanction', 'punishment'],
    fee: ['cost', 'charge', 'payment', 'dues'],
    cost: ['fee', 'charge', 'price'],
    break: ['violate', 'violation', 'breach', 'infraction'],
    illegal: ['prohibited', 'forbidden', 'unlawful', 'violation'],
    banned: ['prohibited', 'forbidden'],
    appeal: ['review', 'petition', 'reconsideration', 'tribunal'],
    court: ['tribunal', 'hearing', 'trial', 'adjudication'],
    trial: ['hearing', 'tribunal', 'proceeding'],
    report: ['disclose', 'disclosure', 'notify', 'notice', 'ledger'],
    leave: ['resign', 'withdraw', 'desert', 'discharge'],
    quit: ['resign', 'withdraw', 'discharge'],
    promote: ['promotion', 'rank', 'advancement'],
    join: ['admission', 'enlist', 'recruit', 'membership'],
    kill: ['lethal', 'slay', 'death', 'homicide'],
    steal: ['theft', 'larceny', 'misappropriation'],
    form: ['application', 'filing', 'petition'],
    arrest: ['detain', 'detention', 'custody', 'apprehend', 'seize', 'confiscation', 'warrant', 'restraint'],
    detain: ['arrest', 'detention', 'custody', 'confine'],
    jail: ['prison', 'confinement', 'detention', 'custody'],
    prison: ['confinement', 'detention', 'custody'],
    secure: ['containment', 'contain', 'breach', 'mitigation', 'quarantine', 'cordon', 'ward', 'seal'],
    contain: ['containment', 'breach', 'quarantine', 'cordon'],
    dangerous: ['hazard', 'hazardous', 'unstable', 'breach', 'risk'],
    danger: ['hazard', 'risk', 'breach'],
    area: ['zone', 'site', 'region', 'premises', 'locus'],
    place: ['site', 'zone', 'premises'],
    unidentified: ['identify', 'identification', 'unknown', 'provenance', 'unregistered', 'unclassified'],
    unknown: ['identify', 'identification', 'unidentified', 'provenance'],
    identify: ['identification', 'provenance', 'appraisal'],
    item: ['object', 'artifact', 'relic', 'specimen', 'device'],
    object: ['artifact', 'relic', 'item', 'specimen'],
    artifact: ['relic', 'object', 'item'],
    weapon: ['armament', 'arms', 'ordnance'],
    soldier: ['trooper', 'legionary', 'personnel', 'rank'],
    officer: ['commander', 'rank', 'superior'],
    desert: ['desertion', 'absence', 'abandon'],
  };

  // Words that say what kind of answer is wanted, not what it is about:
  // they still score a little but a passage doesn't have to contain them.
  const INTENT = new Set(['procedure', 'process', 'steps', 'step', 'happen', 'happens', 'getting', 'get', 'way', 'ways',
    'requirement', 'requirements', 'legal', 'law', 'laws', 'allowed', 'permitted', 'properly', 'correct', 'go', 'going', 'mean', 'means', 'handle', 'handling', 'deal', 'dealing', 'manage', 'treat']);

  const stem = w => {
    if (/^\d/.test(w)) return w;
    if (w.length > 5 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
    if (w.length > 3) return w.replace(/(ments|ment|ings|ing|ions|ion|ers|er|ed|es|s|e)$/, '') || w;
    return w;
  };
  const words = text => String(text || '').toLowerCase().replace(/[’']/g, '').match(/[a-z0-9]+(?:\.[0-9]+)*/g) || [];
  const terms = text => words(text).filter(w => !STOP.has(w)).map(stem);

  const S = { docs: [], post: new Map(), titlePost: new Map(), avgLen: 1, ready: false, book: null, forms: [] };
  window.CodexSearch = S;

  /* One section → its printed pages and paragraphs (shared with the renderer). */
  S.pagesOf = function (section) {
    const items = section.body || [];
    const book = items.some(b => (b.text || '').length > 180);
    return items.map(b => ({
      heading: b.heading || '',
      letter: /^[a-z]+$/i.test(String(b.key || '')) ? b.key : '',
      paras: book ? String(b.text || '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean) : [String(b.text || '')],
      compact: !book,
    }));
  };
  S.pid = (cite, i, j) => `p-${cite}-${i}-${j}`;

  function addDoc(doc, text, titleText, briefText) {
    const toks = terms(text);
    const tf = new Map();
    toks.forEach(t => tf.set(t, (tf.get(t) || 0) + 1));
    doc.len = toks.length || 1;
    doc.title = new Set(terms(titleText));
    doc.brief = new Set(terms(briefText));
    doc.low = String(text).toLowerCase();
    const idx = S.docs.push(doc) - 1;
    doc.title.forEach(t => { let p = S.titlePost.get(t); if (!p) S.titlePost.set(t, p = []); p.push(idx); });
    tf.forEach((n, t) => { let p = S.post.get(t); if (!p) S.post.set(t, p = []); p.push(idx, n); });
  }

  S.build = function (data, forms) {
    if (S.ready) return;
    const t0 = performance.now();
    (data.sections || []).forEach(s => {
      S.pagesOf(s).forEach((pg, i) => pg.paras.forEach((para, j) => {
        addDoc({ kind: 'para', cite: String(s.cite), secTitle: s.title || '', heading: pg.heading, pid: S.pid(s.cite, i, j), text: para },
          para, `${s.title} ${pg.heading}`, s.brief || '');
      }));
      if (!(s.body || []).length && s.brief) {
        addDoc({ kind: 'reserved', cite: String(s.cite), secTitle: s.title || '', heading: 'Not yet written', pid: 's-' + s.cite, text: s.brief }, s.brief, s.title, '');
      }
    });
    S.forms = forms || [];
    S.forms.forEach(f => {
      const text = [f.description, f.instructions, (f.fields || []).map(x => x.label).join(', ')].filter(Boolean).join(' — ');
      addDoc({ kind: 'form', cite: String(f.cite || ''), secTitle: f.title, heading: f.id, pid: 'form-' + f.id, formId: f.id, text }, `${f.title} ${text}`, `${f.title} form`, '');
    });
    S.avgLen = S.docs.reduce((n, d) => n + d.len, 0) / Math.max(1, S.docs.length);
    S.ready = true;
    S.buildMs = Math.round(performance.now() - t0);
  };

  /* Returns ranked results, at most `perSection` paragraphs per §. */
  S.query = function (q, k = 10, perSection = 2) {
    if (!S.ready) return [];
    const all = [...new Set(terms(q))];
    if (!all.length) return [];
    const intent = new Set(words(q).filter(w => INTENT.has(w)).map(stem));
    let own = all.filter(t => !intent.has(t));
    if (!own.length) own = all;
    const N = S.docs.length;
    const weights = new Map(all.map(t => [t, own.includes(t) ? 1 : 0.35]));
    const origin = new Map();   // synonym stem → the reader's word it stands for
    own.forEach(t => (SYN[t] || []).forEach(s => { const st = stem(s); if (!weights.has(st)) { weights.set(st, 0.45); origin.set(st, t); } }));
    [...intent].forEach(t => (SYN[t] || []).forEach(s => { const st = stem(s); if (!weights.has(st)) weights.set(st, 0.2); }));
    const idf = t => { const p = S.post.get(t); const df = p ? p.length / 2 : 0; return Math.log(1 + (N - df + 0.5) / (df + 0.5)); };

    const score = new Map(), hit = new Map(), synHit = new Map();
    const addHit = (i, t) => (hit.get(i) || hit.set(i, new Set()).get(i)).add(t);
    const addSyn = (i, t) => (synHit.get(i) || synHit.set(i, new Set()).get(i)).add(t);
    weights.forEach((w, t) => {
      const p = S.post.get(t); if (!p) return;
      const id = idf(t);
      for (let i = 0; i < p.length; i += 2) {
        const d = S.docs[p[i]], tf = p[i + 1];
        const bm = id * (tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * d.len / S.avgLen));
        score.set(p[i], (score.get(p[i]) || 0) + w * bm);
        if (w === 1) addHit(p[i], t);
        else if (origin.has(t)) addSyn(p[i], origin.get(t));
      }
    });
    // The section title says what a § is about: a title hit counts as covering
    // the word even when the paragraph doesn't repeat it, and pulls in
    // paragraphs that never used the word at all.
    own.forEach(t => {
      const bonus = 1.8 * idf(t);
      (S.titlePost.get(t) || []).forEach(i => { score.set(i, (score.get(i) || 0) + bonus); addHit(i, t); });
    });
    origin.forEach((t, st) => {
      const bonus = 0.9 * idf(st);
      (S.titlePost.get(st) || []).forEach(i => { score.set(i, (score.get(i) || 0) + bonus); addSyn(i, t); });
    });
    const phrase = words(q).filter(w => !STOP.has(w) && !INTENT.has(w)).join(' ');
    const wantsForm = /\b(form|file|filing|apply|application|permit|paperwork|petition)\b/i.test(q);
    const ranked = [];
    score.forEach((sc, idx) => {
      const d = S.docs[idx];
      const own_hits = hit.get(idx) || new Set();
      own.forEach(t => { if (!own_hits.has(t) && d.brief.has(t)) { own_hits.add(t); sc += 0.5 * idf(t); } });
      const syn = synHit.get(idx) || new Set();
      const cover = own.reduce((n, t) => n + (own_hits.has(t) ? 1 : syn.has(t) ? 0.7 : 0), 0) / own.length;
      sc *= 0.35 + cover * cover * 1.65;
      if (phrase.includes(' ') && d.low.includes(phrase)) sc *= 1.4;
      if (d.kind === 'form') sc *= wantsForm ? 1.6 : 0.9;
      if (d.kind === 'reserved') sc *= 0.5;
      ranked.push({ idx, sc, cover });
    });
    ranked.sort((a, b) => b.sc - a.sc);
    const out = [], per = new Map();
    for (const r of ranked) {
      const d = S.docs[r.idx];
      const key = d.kind === 'form' ? d.pid : d.cite;
      if ((per.get(key) || 0) >= perSection) continue;
      per.set(key, (per.get(key) || 0) + 1);
      out.push(Object.assign({ score: r.sc, cover: r.cover }, d));
      if (out.length >= k) break;
    }
    return out;
  };

  /* A ~45-word window around the densest cluster of matches, highlighted. */
  S.snippet = function (text, q, size = 45) {
    const want = new Set(terms(q));
    Object.keys(SYN).forEach(k => { if (want.has(stem(k))) SYN[k].forEach(s => want.add(stem(s))); });
    const toks = String(text).split(/(\s+)/);
    const isHit = w => want.has(stem(w.toLowerCase().replace(/[^a-z0-9.]/g, '')));
    let best = 0, bestAt = 0;
    const wordIdx = toks.map((t, i) => (/\S/.test(t) ? i : -1)).filter(i => i >= 0);
    for (let a = 0; a < wordIdx.length; a += 5) {
      let n = 0; for (let b = a; b < Math.min(a + size, wordIdx.length); b++) if (isHit(toks[wordIdx[b]])) n++;
      if (n > best) { best = n; bestAt = a; }
    }
    const from = wordIdx[bestAt] ?? 0, to = wordIdx[Math.min(bestAt + size, wordIdx.length - 1)] ?? toks.length;
    const html = toks.slice(from, to + 1).map(t => (/\S/.test(t) && isHit(t) ? `<mark>${esc(t)}</mark>` : esc(t))).join('');
    return (from > 0 ? '… ' : '') + html + (to < toks.length - 1 ? ' …' : '');
  };

  /* ── Results panel under the search box ───────────────────────────── */
  S.show = function (q) {
    const box = document.getElementById('codex-results');
    if (!box) return;
    q = String(q || '').trim();
    try { history.replaceState(null, '', q ? '#search=' + encodeURIComponent(q) : location.pathname + location.search); } catch (e) { /* file:// */ }
    if (!q) { box.hidden = true; box.innerHTML = ''; return; }
    const cite = q.replace(/^§\s*/, '').match(/^\d+(?:\.\d+)+$/);
    if (cite && document.getElementById('s-' + cite[0])) {
      box.hidden = false;
      box.innerHTML = `<div class="res-head">Citation</div><a class="res-item" href="#s-${esc(cite[0])}" data-goto="s-${esc(cite[0])}"><b>§ ${esc(cite[0])}</b> ${esc(((typeof CITE_MAP === 'object' && CITE_MAP[cite[0]]) || {}).title || '')}</a>`;
      return;
    }
    const res = S.query(q, 12);
    box.hidden = false;
    if (!res.length) {
      box.innerHTML = `<div class="res-empty">Nothing in this book matches “${esc(q)}”. Try fewer or different words, or <a href="index.html#search=${encodeURIComponent(q)}">search all of Waluipedia →</a></div>`;
      return;
    }
    box.innerHTML = `<div class="res-head"><span>Best passages for “${esc(q)}”</span>
        <button type="button" class="res-ask" data-ask="${esc(q)}">✦ Ask this as a question</button>
        <button type="button" class="res-close" aria-label="Close results">×</button></div>`
      + res.map(r => `<a class="res-item res-${r.kind}" href="#${esc(r.pid)}" data-goto="${esc(r.pid)}"${r.formId ? ` data-open-form="${esc(r.formId)}"` : ''}>
          <span class="res-cite">${r.kind === 'form' ? '📋 Form ' + esc(r.formId) : '§ ' + esc(r.cite)}</span>
          <span class="res-title">${esc(r.secTitle)}${r.heading && r.kind === 'para' ? ' · ' + esc(r.heading) : ''}${r.kind === 'reserved' ? ' · not yet written' : ''}</span>
          <span class="res-snip">${S.snippet(r.text, q)}</span></a>`).join('');
  };

  S.goto = function (id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.closest('.sec')?.classList.remove('collapsed', 'hidden');
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  };

  let timer = 0;
  document.addEventListener('input', e => {
    if (e.target.id !== 'codex-search') return;
    clearTimeout(timer);
    timer = setTimeout(() => S.show(e.target.value), 160);
  });
  document.addEventListener('keydown', e => {
    if (e.target.id === 'codex-search' && e.key === 'Enter') { e.preventDefault(); S.show(e.target.value); document.querySelector('#codex-results .res-item')?.focus(); }
  });
  document.addEventListener('click', e => {
    const item = e.target.closest('#codex-results [data-goto]');
    if (item && !item.dataset.openForm) { e.preventDefault(); S.goto(item.dataset.goto); return; }
    if (e.target.closest('#codex-results .res-close')) { const b = document.getElementById('codex-results'); b.hidden = true; }
  });
})();
