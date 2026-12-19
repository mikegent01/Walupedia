/* "Ask the book" panel for the shared rulebook page (codex.html).
 *
 * A question → CodexSearch picks the best passages → only those go to the
 * local LM Studio server (OpenAI-style /v1/chat/completions, streamed) with
 * orders to answer from them and cite § numbers. The § cites in the answer
 * are links. With no LM Studio (the published site, or it isn't running) the
 * panel shows the passages themselves, so it still answers with sources.
 *
 * Globals used: CODEX_BOOK, CodexSearch, linkCites(), esc().
 */
(function () {
  'use strict';

  const LS_BASE = 'codex-lm-base', LS_MODEL = 'codex-lm-model';
  const DEFAULT_BASE = 'http://127.0.0.1:1234/v1';
  const PASSAGES = 8, PASSAGE_CHARS = 900;
  const A = { thread: [], online: null, models: [], busy: false };
  window.CodexAsk = A;

  const base = () => (localStorage.getItem(LS_BASE) || DEFAULT_BASE).replace(/\/+$/, '');
  const $ = id => document.getElementById(id);

  function panelHtml() {
    return `<aside class="codex-ask" id="codex-ask" aria-label="Ask this book" hidden>
      <header class="ask-head">
        <div><b>✦ Ask the ${esc(CODEX_BOOK.short || 'book')}</b><span id="ask-state" class="ask-state">checking…</span></div>
        <button type="button" class="ask-x" data-ask-close aria-label="Close">×</button>
      </header>
      <div class="ask-thread" id="ask-thread">
        <div class="ask-hint">Ask in plain words — “what's the procedure for ${esc((CODEX_BOOK.searchExamples || ['a permit'])[2] || 'a permit')}?”,
        “what happens if I break § ${esc((CODEX_BOOK.firstCite) || '1.1')}?”. Answers quote the book with § links you can click.</div>
      </div>
      <form class="ask-form" id="ask-form">
        <textarea id="ask-input" rows="2" placeholder="Ask a question about this book…" aria-label="Your question"></textarea>
        <button type="submit" id="ask-send">Ask</button>
      </form>
      <details class="ask-settings"><summary>AI settings</summary>
        <label>LM Studio address <input id="ask-base" value="${esc(base())}"></label>
        <label>Model <select id="ask-model"><option value="">(first loaded)</option></select></label>
        <div class="ask-note">Answers use LM Studio on this computer. Start it with <code>python3 start.py</code>, load a model, and switch on CORS in LM Studio's server settings. Without it you get the matching passages instead.</div>
      </details>
    </aside>
    <button type="button" class="ask-fab" id="ask-fab" data-ask-open title="Ask this book a question">✦ Ask</button>`;
  }

  A.mount = function () {
    if ($('codex-ask')) return;
    document.body.insertAdjacentHTML('beforeend', panelHtml());
    $('ask-form').addEventListener('submit', e => { e.preventDefault(); A.ask($('ask-input').value); });
    $('ask-input').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); A.ask($('ask-input').value); } });
    $('ask-base').addEventListener('change', e => { localStorage.setItem(LS_BASE, e.target.value.trim() || DEFAULT_BASE); A.online = null; probe(); });
    $('ask-model').addEventListener('change', e => localStorage.setItem(LS_MODEL, e.target.value));
  };

  A.open = function (q) {
    A.mount();
    $('codex-ask').hidden = false;
    document.body.classList.add('ask-open');
    if (A.online === null) probe();
    if (q) { $('ask-input').value = q; A.ask(q); } else $('ask-input').focus();
  };
  A.close = () => { if ($('codex-ask')) $('codex-ask').hidden = true; document.body.classList.remove('ask-open'); };

  async function probe() {
    const st = $('ask-state');
    if (st) { st.textContent = 'checking…'; st.className = 'ask-state'; }
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 1800);
      const r = await fetch(base() + '/models', { signal: ctl.signal }); clearTimeout(t);
      const j = await r.json();
      A.models = (j.data || []).map(m => m.id).filter(id => !/embed/i.test(id));
      A.online = A.models.length > 0;
    } catch (e) { A.online = false; A.models = []; }
    const sel = $('ask-model'), saved = localStorage.getItem(LS_MODEL) || '';
    if (sel) sel.innerHTML = '<option value="">(first loaded)</option>' + A.models.map(m => `<option${m === saved ? ' selected' : ''}>${esc(m)}</option>`).join('');
    if (st) {
      st.textContent = A.online ? 'AI on · LM Studio' : A.models.length === 0 && A.online === false ? 'AI off · showing passages' : '';
      st.className = 'ask-state ' + (A.online ? 'on' : 'off');
    }
    return A.online;
  }

  function addMsg(role, html) {
    const t = $('ask-thread');
    t.insertAdjacentHTML('beforeend', `<div class="ask-msg ask-${role}">${html}</div>`);
    t.scrollTop = t.scrollHeight;
    return t.lastElementChild;
  }

  /* Model text → safe HTML: escape, link § and forms, keep lists and bold. */
  function format(text) {
    return String(text).replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim().split(/\n{2,}/).map(block => {
      const html = linkCites(block).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
      return `<p>${html}</p>`;
    }).join('');
  }

  function sourcesHtml(passages) {
    return `<div class="ask-sources"><b>Sources</b>${passages.map((p, i) =>
      `<a href="#${esc(p.pid)}" data-goto-ask="${esc(p.pid)}"${p.formId ? ` data-open-form="${esc(p.formId)}"` : ''}>[${i + 1}] ${p.kind === 'form' ? 'Form ' + esc(p.formId) : '§ ' + esc(p.cite)} ${esc(p.secTitle)}</a>`).join('')}</div>`;
  }

  A.ask = async function (q) {
    q = String(q || '').trim();
    if (!q || A.busy) return;
    $('ask-input').value = '';
    addMsg('q', esc(q));
    // Follow-ups ("and the fee?") keep the previous question in the search.
    const prev = A.thread.length ? A.thread[A.thread.length - 1].q : '';
    let passages = CodexSearch.query(q, PASSAGES, 2);
    if (prev && (passages.length < 3 || q.split(/\s+/).length < 5)) passages = CodexSearch.query(prev + ' ' + q, PASSAGES, 2);
    if (!passages.length) { addMsg('a', `<p>The book has nothing on that yet. Try other words, or <a href="index.html#search=${encodeURIComponent(q)}">search all of Waluipedia →</a></p>`); return; }

    if (A.online === null) await probe();
    if (!A.online) {
      addMsg('a', `<p class="ask-off">AI is off here, so these are the passages that best answer it:</p>`
        + passages.slice(0, 5).map(p => `<blockquote><a href="#${esc(p.pid)}" data-goto-ask="${esc(p.pid)}"${p.formId ? ` data-open-form="${esc(p.formId)}"` : ''}>${p.kind === 'form' ? 'Form ' + esc(p.formId) : '§ ' + esc(p.cite)} — ${esc(p.secTitle)}</a><br>${CodexSearch.snippet(p.text, q, 60)}</blockquote>`).join(''));
      A.thread.push({ q, a: '' });
      return;
    }

    A.busy = true; $('ask-send').disabled = true;
    const msg = addMsg('a', '<p class="ask-wait">Reading the passages…</p>');
    const context = passages.map((p, i) => `[${i + 1}] ${p.kind === 'form' ? `Form ${p.formId} (under § ${p.cite})` : `§ ${p.cite}`} — ${p.secTitle}${p.heading && p.kind === 'para' ? ' / ' + p.heading : ''}\n${p.text.slice(0, PASSAGE_CHARS)}`).join('\n\n');
    const history = A.thread.slice(-2).flatMap(t => t.a ? [{ role: 'user', content: t.q }, { role: 'assistant', content: t.a.slice(0, 600) }] : []);
    const messages = [
      { role: 'system', content: `You are the reference clerk for "${CODEX_BOOK.title}". Answer the reader's question using ONLY the numbered passages from the book.\n`
        + `- Lead with the direct answer in one or two sentences. If they ask for a procedure, give numbered steps.\n`
        + `- Back every rule with its citation in the form (§ 400.1); name forms as "Form ${CODEX_BOOK.formPrefix || 'MG'}-400A" when a passage names one.\n`
        + `- If the passages don't settle it, say so plainly and point to the closest §. Never invent § numbers, forms, fees or officials.\n`
        + `- Keep it under 220 words. No preamble, no apologies.` },
      ...history,
      { role: 'user', content: `Question: ${q}\n\nPassages:\n${context}` },
    ];
    let text = '';
    try {
      const r = await fetch(base() + '/chat/completions', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: localStorage.getItem(LS_MODEL) || A.models[0], messages, temperature: 0.2, max_tokens: 700, stream: true }),
      });
      if (!r.ok || !r.body) throw new Error('LM Studio answered ' + r.status);
      const reader = r.body.getReader(), dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split('\n'); buf = lines.pop();
        for (const line of lines) {
          const m = line.match(/^data:\s*(.+)$/); if (!m || m[1] === '[DONE]') continue;
          try { text += JSON.parse(m[1]).choices?.[0]?.delta?.content || ''; } catch (e) { /* partial frame */ }
        }
        msg.innerHTML = format(text) || '<p class="ask-wait">Thinking…</p>';
        $('ask-thread').scrollTop = $('ask-thread').scrollHeight;
      }
      msg.innerHTML = format(text) + sourcesHtml(passages);
    } catch (e) {
      A.online = false; probe();
      msg.innerHTML = `<p class="ask-off">Couldn't reach the AI (${esc(e.message)}). The best passages are listed below.</p>` + sourcesHtml(passages);
    }
    A.thread.push({ q, a: text });
    A.busy = false; $('ask-send').disabled = false;
  };

  document.addEventListener('click', e => {
    const open = e.target.closest('[data-ask-open], [data-ask]');
    if (open) { e.preventDefault(); A.open(open.dataset.ask || ''); return; }
    if (e.target.closest('[data-ask-close]')) { A.close(); return; }
    const go = e.target.closest('[data-goto-ask]');
    if (go && !go.dataset.openForm) { e.preventDefault(); CodexSearch.goto(go.dataset.gotoAsk); }
  });
})();
