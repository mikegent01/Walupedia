// The only part that talks to this computer. A web page may not reach
// 127.0.0.1 itself; the extension may, for the one address in the manifest.
'use strict';

const INBOX = 'http://127.0.0.1:8787/api/inbox';

chrome.runtime.onMessage.addListener((item, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return;
  const body = JSON.stringify({ kind: item.kind, name: item.name, data: item.data });
  fetch(INBOX, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })
    .then(async res => {
      const out = await res.json().catch(() => ({}));
      // A server from before the inbox existed answers "unknown endpoint".
      if (!res.ok || !out.id) throw new Error(out.error || 'the server answered ' + res.status);
      reply({ ok: true });
    })
    .catch(error => reply({
      ok: false,
      why: error instanceof TypeError ? 'the Waluipedia workflow server is not running' : error.message,
    }));
  return true;      // the reply comes later
});
