// The button on character.ai. It reads with the sign-in the page already has;
// that token goes to neo.character.ai (character.ai's own API) and nowhere
// else: it is not stored, logged, exported or handed to background.js.
'use strict';

(() => {
  const API = 'https://neo.character.ai/';
  const AVATARS = 'https://characterai.io/i/200/static/avatars/';

  // ---- reading character.ai -------------------------------------------

  async function api(token, path, body) {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(API + path, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Token ' + token }) },
        ...(body && { body: JSON.stringify(body) }),
      });
      if (res.ok) return res.json();
      if (res.status === 429 && attempt < 3) {
        await new Promise(r => setTimeout(r, 2000 * (attempt + 1)));
        continue;
      }
      if (res.status === 401) throw new Error('character.ai says you are not signed in; reload the page and try again');
      throw new Error('character.ai answered ' + res.status);
    }
  }

  /** Props for the page as it is now. The copy in the document is the one
   *  from the first load, which goes stale as the site moves between pages. */
  async function currentProps() {
    try {
      const res = await fetch(location.href, { credentials: 'same-origin' });
      if (res.ok) return CAI.pageProps(await res.text());
    } catch { /* fall back to the first load */ }
    return CAI.pageProps(document.documentElement.innerHTML);
  }

  async function avatarData(file) {
    if (!file) return '';
    const url = AVATARS + file;
    try {
      const res = await fetch(url);
      if (!res.ok) return url;
      const blob = await res.blob();
      return await new Promise((done, failed) => {
        const reader = new FileReader();
        reader.onload = () => done(reader.result);
        reader.onerror = failed;
        reader.readAsDataURL(blob);
      });
    } catch { return url; }
  }

  async function collect(page, want, progress) {
    progress('Reading the character…');
    const props = await currentProps();
    const token = typeof props.token === 'string' ? props.token : '';
    // A profile's address holds a short code; the API wants the full id.
    const about = props.prefetchedAboutInfo || props.prefetchedCharacterInfo || {};
    const id = page.kind === 'character' ? about.external_id || page.id : page.id;
    const info = await api(token, 'character/v1/get_character_info', { external_id: id, lang: 'en' });
    let character = info.character;
    if (!character) throw new Error('character.ai would not show this character');

    const items = [];
    if (want.card) {
      // The definition is only shown to its author, or when it is public.
      try {
        const full = token && (await api(token, 'character/v1/get_character', { external_id: id })).character;
        if (full) character = { ...character, ...full };
      } catch { /* not ours to see: the public card will do */ }
      const card = CAI.toCard(character, await avatarData(character.avatar_file_name));
      items.push({ kind: 'card', name: card.data.name, data: card });
    }
    if (want.chat) {
      if (!token) throw new Error('sign in to character.ai to export a chat');
      let chatId = page.chatId;
      if (!chatId) {
        const recent = await api(token, 'chats/recent/' + encodeURIComponent(id));
        chatId = recent.chats && recent.chats[0] && recent.chats[0].chat_id;
        if (!chatId) throw new Error('there is no chat with this character yet');
      }
      const name = character.participant__name || character.name;
      let pages = 0;
      const turns = await CAI.allTurns(next => {
        progress('Reading the chat… page ' + ++pages);
        return api(token, 'turns/' + encodeURIComponent(chatId) + '/' + (next ? '?next_token=' + encodeURIComponent(next) : ''));
      });
      items.push({ kind: 'chat', name: name + ' (character.ai)', data: CAI.toChat(turns, name) });
    }
    return items;
  }

  // ---- handing it over ------------------------------------------------

  function download(item) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(item.data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = CAI.fileName(item.name, item.kind);
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  async function run(want, progress) {
    const page = CAI.readPage(location.href);
    if (!page) throw new Error('open a character or a chat first');
    const items = await collect(page, want, progress);
    progress('Sending to Waluipedia…');
    let why = '';
    const saved = [];
    for (const item of items) {              // the card first, then its chat
      const out = await chrome.runtime.sendMessage(item).catch(error => ({ ok: false, why: error.message }));
      if (out && out.ok) continue;
      why = (out && out.why) || 'no answer';
      download(item);
      saved.push(item.kind);
    }
    if (saved.length) {
      return 'Not sent: ' + why + '. Downloaded the ' + saved.join(' and the ') + ' instead; import ' +
        (saved.length > 1 ? 'them, card first,' : 'it') + ' in the chatroom.';
    }
    return 'Sent. Open or switch to the Waluipedia chatroom to import.';
  }

  // ---- the button -----------------------------------------------------

  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `
    <style>
      :host { position: fixed; right: 16px; bottom: 88px; z-index: 2147483000; font: 14px/1.4 system-ui, sans-serif; }
      :host([hidden]) { display: none; }
      div { display: flex; flex-direction: column; align-items: stretch; gap: 6px; margin-bottom: 6px; }
      div[hidden], p[hidden] { display: none; }
      button { font: inherit; color: #fff; background: #4b2a7b; border: 1px solid #8f6cc9; border-radius: 18px; padding: 7px 14px; cursor: pointer; }
      button:hover { background: #5d3796; }
      button:disabled { opacity: .6; cursor: default; }
      p { max-width: 260px; margin: 0 0 6px; padding: 8px 12px; border-radius: 10px; background: #1d1427; color: #f2ecfa; }
    </style>
    <p role="status" hidden></p>
    <div hidden>
      <button data-want="card">Character card</button>
      <button data-want="chat">Current chat</button>
      <button data-want="card chat">Both</button>
    </div>
    <button id="main" aria-expanded="false">Export to Waluipedia</button>`;
  const main = root.querySelector('#main');
  const menu = root.querySelector('div');
  const status = root.querySelector('p');
  const say = text => { status.textContent = text; status.hidden = !text; };
  const showMenu = open => { menu.hidden = !open; main.setAttribute('aria-expanded', String(open)); };

  main.onclick = () => { say(''); showMenu(menu.hidden); };
  menu.onclick = async event => {
    const want = event.target.dataset && event.target.dataset.want;
    if (!want) return;
    showMenu(false);
    main.disabled = true;
    try {
      say(await run({ card: want.includes('card'), chat: want.includes('chat') }, say));
    } catch (error) {
      say('Export failed: ' + error.message + '.');
    } finally {
      main.disabled = false;
    }
  };

  // The site changes pages without reloading, so the address is watched.
  let last = null;
  const follow = () => {
    if (location.href === last) return;
    last = location.href;
    const page = CAI.readPage(last);
    host.hidden = !page;
    if (page) root.querySelector('[data-want="chat"]').textContent = page.kind === 'chat' ? 'Current chat' : 'Latest chat';
    if (!main.disabled) { say(''); showMenu(false); }
  };
  follow();
  setInterval(follow, 1000);
  document.documentElement.append(host);
})();
