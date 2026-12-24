// The character.ai exporter, end to end on made-up data: the extension's
// conversion, the workflow server's inbox and its guards, and the chatroom
// page importing a card and then its chat.
//
//   npm i --no-save jsdom@26.1.0
//   node tools/tests/test-cai-export.mjs
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmdirSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JSDOM, VirtualConsole } from 'jsdom';

const repoRoot = new URL('../../', import.meta.url);
const read = path => readFileSync(new URL(path, repoRoot), 'utf8');
const PORT = 18990;
const BASE = `http://127.0.0.1:${PORT}`;
const wait = ms => new Promise(r => setTimeout(r, ms));

let ok = true;
const check = (name, cond) => { console.log((cond ? 'OK  ' : 'FAIL'), name); if (!cond) ok = false; };
const fails = async fn => { try { await fn(); return ''; } catch (e) { return e.message; } };

// ---- conversion ----
(0, eval)(read('tools/cai-export-extension/convert.js'));
const CAI = globalThis.CAI;

check('page: a chat, a chat with a history id, and a profile are recognised',
  CAI.readPage('https://character.ai/chat/Ab_-9').id === 'Ab_-9' &&
  CAI.readPage('https://character.ai/chat/Ab?hist=c-1').chatId === 'c-1' &&
  CAI.readPage('https://character.ai/character/M6f5/some-name').kind === 'character');
check('page: the home page, the editor and new characters are not',
  ['', 'character/new', 'character/Ab/edit', 'search/?q=x', 'chat'].every(p => CAI.readPage('https://character.ai/' + p) === null));
check('page: sign-in props are read out of the document, and a page without them is survivable',
  CAI.pageProps('<script id="__NEXT_DATA__" type="application/json">{"props":{"pageProps":{"token":"t"}}}</script>').token === 't' &&
  Object.keys(CAI.pageProps('<html></html>')).length === 0);

const LONG = 'The lantern swung over the wet stones. '.repeat(150).trim();       // ~5,800 characters
const card = CAI.toCard({
  participant__name: 'Orla Fenwick', name: 'orla', title: 'Lamplighter', description: 'Keeps the harbour lit.',
  greeting: 'Mind the step.\n\n*She lifts the lantern.*', user__username: 'sampler', additional_greetings: null,
  definition: 'Dry, patient.\n{{char}}: The tide does not wait.\n{{user}}: Neither do I.',
}, 'data:image/webp;base64,AAAA');
check('card: standard v2, with notes and sample dialogue kept apart',
  card.spec === 'chara_card_v2' && card.data.name === 'Orla Fenwick' && card.data.personality === 'Dry, patient.' &&
  card.data.mes_example.startsWith('{{char}}: The tide') && card.data.first_mes.includes('\n\n') &&
  card.data.avatar.startsWith('data:'));
check('card: a character with no visible definition still makes a card',
  CAI.toCard({ name: 'Bo' }).data.personality === '' && CAI.toCard({ name: 'Bo' }).data.avatar === 'none');

const turn = (id, human, picked, ...texts) => ({
  turn_key: { chat_id: 'c', turn_id: id }, author: human ? { name: 'Sam', is_human: true } : { name: 'Orla Fenwick' },
  candidates: texts.map((raw_content, i) => ({ candidate_id: id + i, raw_content })), primary_candidate_id: id + picked,
});
const PAGES = {
  '': { turns: [turn('t4', false, 1, 'rejected swipe', LONG), turn('t3', true, 0, 'And now?')], meta: { next_token: 'older' } },
  older: { turns: [turn('t3', true, 0, 'And now?'), turn('t2', true, 0, 'Evening.'), turn('t1', false, 0, 'Mind the step.\n\n*She lifts the lantern.*')], meta: { next_token: null } },
};
const asked = [];
const chat = CAI.toChat(await CAI.allTurns(async t => { asked.push(t); return PAGES[t]; }), 'Orla Fenwick');
check('chat: every page is read, oldest first, with no turn twice',
  asked.join() === ',older' && chat.messages.map(m => m.mes.slice(0, 8)).join('|') === 'Mind the|Evening.|And now?|The lant');
check('chat: only the chosen swipe is kept, and the speakers are marked',
  !JSON.stringify(chat).includes('rejected') && chat.messages.map(m => m.is_user).join() === 'false,true,true,false');
check('chat: a repeating page, an unknown shape and an empty chat are errors, not half a chat',
  /same page/.test(await fails(() => CAI.allTurns(async () => ({ turns: [], meta: { next_token: 'x' } })))) &&
  /shape/.test(await fails(() => CAI.allTurns(async () => ({ nope: 1 })))) &&
  /no messages/.test(await fails(() => CAI.toChat([], 'x'))));
check('file: a character name cannot steer the download path', !/[\\/:]/.test(CAI.fileName('../../a:b', 'card')));

// ---- the extension folder ----
const manifest = JSON.parse(read('tools/cai-export-extension/manifest.json'));
const id = [...createHash('sha256').update(Buffer.from(manifest.key, 'base64')).digest('hex').slice(0, 32)]
  .map(c => String.fromCharCode(97 + parseInt(c, 16))).join('');
const EXTENSION = 'chrome-extension://' + id;
check('extension: it asks for character.ai and the local server only',
  !manifest.permissions && manifest.host_permissions.join() === 'http://127.0.0.1:8787/*' &&
  manifest.content_scripts.flatMap(c => c.matches).join() === 'https://character.ai/*');
check('extension: the server trusts the id its key gives it', read('workflow/chat_inbox.py').includes(EXTENSION));

// ---- the inbox ----
const inboxDir = mkdtempSync(join(tmpdir(), 'cai-inbox-'));
const server = spawn(process.platform === 'win32' ? 'python' : 'python3', ['workflow/server.py'], {
  cwd: repoRoot, stdio: 'ignore',
  env: { ...process.env, WORKFLOW_PORT: String(PORT), WORKFLOW_HOST: '127.0.0.1', WORKFLOW_INBOX_DIR: inboxDir },
});
const stop = () => { try { server.kill(); } catch {} };
process.on('exit', stop);

// fetch() will not let a test set Host or Origin freely, so this is by hand.
const call = (method, path, { origin, host, body } = {}) => new Promise((done, failed) => {
  const data = body === undefined ? null : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  const req = http.request({ port: PORT, host: '127.0.0.1', method, path, headers: {
    ...(origin && { Origin: origin }), ...(host && { Host: host }),
    ...(data && { 'Content-Type': 'application/json', 'Content-Length': data.length }) } }, res => {
    let text = '';
    res.on('data', d => { text += d; }).on('end', () => {
      let json = {}; try { json = JSON.parse(text); } catch {}
      done({ status: res.statusCode, headers: res.headers, json });
    });
  });
  req.on('error', failed);
  req.end(data || undefined);
});
let up = false;
for (let i = 0; i < 80 && !up; i++) { up = await call('GET', '/api/inbox').then(() => true, () => false); if (!up) await wait(150); }
if (!up) { console.error('FAIL the workflow server never came up'); process.exit(1); }

const cardItem = { kind: 'card', name: card.data.name, data: card };
const chatItem = { kind: 'chat', name: 'Orla Fenwick (character.ai)', data: chat };
const post = (body, opts) => call('POST', '/api/inbox', { origin: EXTENSION, body, ...opts });

check('guard: other sites, other extensions, "null" and no origin cannot post',
  (await Promise.all(['https://evil.example', 'chrome-extension://' + 'a'.repeat(32), 'null', 'http://localhost.evil.example', undefined]
    .map(origin => post(cardItem, { origin })))).every(r => r.status === 403 && !r.headers['access-control-allow-origin']));
check('guard: a re-pointed hostname cannot read the inbox',
  (await call('GET', '/api/inbox', { host: 'evil.example:' + PORT })).status === 403);
check('guard: preflight names the one origin, never *',
  (await call('OPTIONS', '/api/inbox', { origin: 'http://127.0.0.1:8765' })).headers['access-control-allow-origin'] === 'http://127.0.0.1:8765' &&
  (await call('OPTIONS', '/api/inbox', { origin: 'https://evil.example' })).status === 403);
const guard = spawn(process.platform === 'win32' ? 'python' : 'python3', ['-c',
  'import sys; sys.path.insert(0, "workflow"); import chat_inbox as c\n' +
  'h = "127.0.0.1:8787"\n' +
  'assert c.refusal("192.168.1.9", h, c.EXTENSION_ORIGIN, "POST") and c.refusal("100.64.0.2", h, None, "GET")\n' +
  'assert not c.refusal("127.0.0.1", h, None, "GET") and not c.refusal("::1", "[::1]:8787", c.EXTENSION_ORIGIN, "POST")\n' +
  'assert not c.refusal("::ffff:127.0.0.1", "localhost:8787", "http://localhost:9000", "POST")\n'], { cwd: repoRoot, stdio: 'inherit' });
check('guard: another computer is refused, whatever it claims', await new Promise(r => guard.on('exit', c => r(c === 0))));
check('inbox: junk is refused',
  (await Promise.all([{ kind: 'card', data: {} }, { kind: 'chat', data: { messages: [] } }, { kind: 'state', data: { rooms: [] } },
    { kind: 'chat', data: { messages: [{ mes: 5 }] } }].map(b => post(b)))).every(r => r.status === 400));
const tooBig = await call('POST', '/api/inbox', { origin: EXTENSION, body: ' '.repeat(16 * 1024 * 1024 + 1) })
  .then(r => r.status === 400, () => true);       // the server may hang up mid-upload
check('inbox: an oversized import is refused', tooBig && readdirSync(inboxDir).length === 0);
const strays = ['../saves/chatroom', '..%2Fserver', 'C:\\x', ''];
check('inbox: an id is never a path',
  (await Promise.all(strays.map(s => call('POST', '/api/inbox-ack', { origin: EXTENSION, body: { id: s } })))).every(r => r.status === 400) &&
  (await call('GET', '/api/inbox?id=..%2Fsaves%2Fchatroom')).status === 400);

// The chat is posted first here, to prove the page still takes the card first.
check('inbox: a chat and a card are stored', (await post(chatItem)).json.id && (await post(cardItem)).json.id);
const pending = (await call('GET', '/api/inbox')).json.items;
check('inbox: both are listed, and one can be read back',
  pending.map(i => i.kind).join() === 'chat,card' &&
  (await call('GET', '/api/inbox?id=' + pending[1].id)).json.data.data.name === 'Orla Fenwick');

// ---- the chatroom ----
const virtualConsole = new VirtualConsole();
virtualConsole.on('jsdomError', e => console.log('   page error:', e.message));
const KEY = 'waluipedia-chatroom-v1';
const boot = async stored => {
  const html = await (await fetch(BASE + '/roleplay')).text();
  return new JSDOM(html, {
    url: BASE + '/roleplay', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole,
    beforeParse(window) {
      window.localStorage.setItem(KEY, stored);
      // The disk save is whatever this checkout has lying about: not ours.
      window.fetch = (url, opts) => String(url).includes('chatroom-save') ? Promise.reject(new Error('no saves here'))
        : fetch(new URL(url, BASE), opts && opts.method === 'POST'
        ? { ...opts, headers: { ...opts.headers, Origin: BASE } } : opts);
      window.speechSynthesis = { speak() {}, cancel() {} };
      window.SpeechSynthesisUtterance = function () {};
    },
  });
};
const until = async fn => { for (let i = 0; i < 150; i++) { if (await fn()) return true; await wait(100); } return false; };
const empty = async () => (await call('GET', '/api/inbox')).json.items.length === 0;
const stateOf = dom => JSON.parse(dom.window.localStorage.getItem(KEY));

const dom = await boot(JSON.stringify({ settings: { autosave: 'off' } }));
check('chatroom: opening the page empties the inbox', await until(empty));
let state = stateOf(dom);
let room = state.rooms[0] || { cast: [], messages: [] };
const guest = (state.newChars || [])[0] || {};
check('chatroom: the card became a guest, portrait and greeting included',
  state.newChars.length === 1 && guest.name === 'Orla Fenwick' && guest.image.startsWith('data:image/webp') &&
  guest.card.first_mes.includes('\n\n') && guest.description.includes('Keeps the harbour lit.'));
check('chatroom: the chat opened as its own room, matched to that card',
  state.rooms.length === 1 && state.active === room.id && room.cast.length === 1 && room.cast[0].id === guest.id &&
  room.messages.map(m => m.role).join() === 'char,user,user,char');
check('chatroom: long messages and paragraph breaks survive',
  room.messages[3].text === LONG && room.messages[0].text === 'Mind the step.\n\n*She lifts the lantern.*');

// A page that is already open picks new arrivals up on focus, and a chat
// sent on its own finds the card imported in an earlier session. (The first
// window is left open: jsdom's timers outlive close() and would throw.)
const again = await boot(JSON.stringify(state));
await until(() => again.window.document.querySelectorAll('.card, .pick, [data-solo]').length > 20);
await wait(500);
const lone = { messages: [{ name: 'Nobody Filed', is_user: false, mes: 'Hello.' }, { name: 'Sam', is_user: true, mes: 'Hi.' }] };
await post({ ...chatItem, data: { messages: chat.messages.slice(0, 2) } });
await post({ kind: 'chat', name: 'lone', data: lone });
const input = again.window.document.getElementById('input');
if (input) input.value = 'half a thought';
again.window.dispatchEvent(new again.window.Event('focus'));
await wait(600);
check('chatroom: nothing is imported over a half-typed turn', (await call('GET', '/api/inbox')).json.items.length === 2);
if (input) input.value = '';
again.window.dispatchEvent(new again.window.Event('focus'));
check('chatroom: coming back to the page imports what arrived since', await until(empty));
state = stateOf(again);
const [newest, second] = state.rooms;
check('chatroom: a chat on its own reuses the full card from last time',
  state.rooms.length === 3 && second.cast[0].id === guest.id && second.cast[0].description.includes('harbour') &&
  state.newChars.filter(c => c.name === 'Orla Fenwick').length === 1);
check('chatroom: a speaker with no card becomes a bare guest, not the player',
  newest.cast[0].name === 'Nobody Filed' && newest.messages.map(m => m.role).join() === 'char,user');

stop();
if (existsSync(inboxDir) && !readdirSync(inboxDir).length) rmdirSync(inboxDir);
console.log(ok ? 'ALL CAI EXPORT TESTS PASS' : 'CAI EXPORT TESTS FAILED');
process.exit(ok ? 0 : 1);
