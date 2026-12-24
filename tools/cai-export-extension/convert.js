// character.ai's records -> the files the chatroom already imports. No
// network and no page in here, so tools/tests/test-cai-export.mjs can run it.
'use strict';

globalThis.CAI = (() => {
  const str = value => (typeof value === 'string' ? value : '').trim();

  /** What page this is: a chat, a character's profile, or neither. */
  function readPage(url) {
    const { pathname, searchParams } = new URL(url);
    const m = /^\/(chat|character)\/([\w-]+)(?:\/([^/]*))?\/?$/.exec(pathname);
    if (!m || m[2] === 'new' || m[3] === 'edit') return null;
    return { kind: m[1], id: m[2], chatId: searchParams.get('hist') || '' };
  }

  /** The JSON Next.js ships in the page: sign-in, and the character on a profile. */
  function pageProps(html) {
    const m = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html);
    try { return JSON.parse(m[1]).props.pageProps || {}; } catch { return {}; }
  }

  /** A definition is notes, then often sample dialogue; a card keeps them apart. */
  function splitDefinition(text) {
    const at = text.search(/^\s*(?:\{\{(?:char|user|random_user_\d+)\}\}\s*:|END_OF_DIALOG)/m);
    return at < 0 ? [text, ''] : [text.slice(0, at).trim(), text.slice(at).trim()];
  }

  function toCard(c, avatar) {
    const name = str(c.participant__name) || str(c.name);
    if (!name) throw new Error('character.ai sent no name for this character');
    const [notes, dialogue] = splitDefinition(str(c.definition));
    return {
      spec: 'chara_card_v2',
      spec_version: '2.0',
      data: {
        name,
        description: [str(c.title), str(c.description)].filter(Boolean).join('\n\n'),
        personality: notes,
        scenario: '',
        first_mes: str(c.greeting),
        mes_example: dialogue,
        creator_notes: 'Exported from character.ai.',
        system_prompt: '',
        post_history_instructions: '',
        alternate_greetings: (Array.isArray(c.additional_greetings) ? c.additional_greetings : [])
          .map(g => str(g) || str(g && (g.greeting || g.text))).filter(Boolean),
        tags: [],
        creator: str(c.user__username),
        character_version: '',
        avatar: avatar || 'none',
        extensions: {},
      },
    };
  }

  /** Turns arrive newest first; each may hold several swipes, one of them chosen. */
  function toChat(turns, characterName) {
    const seen = new Set();
    const messages = [];
    for (const turn of [...turns].reverse()) {
      const key = turn.turn_key && turn.turn_key.turn_id;
      if (key && seen.has(key)) continue;
      seen.add(key);
      const swipes = turn.candidates || [];
      const picked = swipes.find(s => s.candidate_id === turn.primary_candidate_id) || swipes[0];
      const mes = str(picked && picked.raw_content);
      if (!mes) continue;
      const author = turn.author || {};
      const human = author.is_human === true;
      messages.push({ name: str(author.name) || (human ? 'You' : characterName), is_user: human, mes });
    }
    if (!messages.length) throw new Error('that chat has no messages in it yet');
    return { messages };
  }

  /** Every page of a chat. `get(token)` fetches one. Stops with an error
   *  rather than quietly handing back half a chat. */
  async function allTurns(get) {
    const turns = [], tokens = new Set();
    let token = '';
    do {
      const page = await get(token);
      if (!page || !Array.isArray(page.turns)) throw new Error('character.ai sent the chat in a shape this extension does not know');
      turns.push(...page.turns);
      token = (page.meta && page.meta.next_token) || '';
      if (token && tokens.has(token)) throw new Error('character.ai kept sending the same page of the chat');
      tokens.add(token);
    } while (token);
    return turns;
  }

  const fileName = (name, kind) =>
    (name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'character') + '.' + kind + '.json';

  return { readPage, pageProps, toCard, toChat, allTurns, fileName };
})();
