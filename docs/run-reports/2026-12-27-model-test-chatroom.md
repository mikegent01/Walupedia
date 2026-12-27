# Model test: chatroom, 2026-12-27

Is `qwen/qwen3-coder-30b` better than the installed models for the chatroom?
**No.** It was last or tied for last on every scored call, and slowest at replies.

Same 48 prompts per model, built and parsed by `assets/chatroom/chatroom-core.js`
from saved scenes, 8192 context, thinking off, RTX 3060 Ti (8 GB). Scored calls are
4 situations x 3 tries each, so treat small gaps as noise.

| | Qwen3.5 9B Defiant Fable | Gemma 4 12B QAT | Qwen3 Coder 30B |
|---|---|---|---|
| Who speaks next (director) | 9/12 | **12/12** | 6/12 |
| Staging the group | **9/12** | 3/12 | 3/12 |
| Staging replies the page could read | **11/12** | 6/12 | 3/12 |
| Sheet upkeep, right and nothing invented | 6/12 | 6/12 | 3/12 |
| Character reply, median seconds (6 replies) | **11.3** | 13.8 | 26.2 |

- **Coder:** sent the turn to Waluigi when the player had been asked, or had asked
  about the place. Usually left out the required `ORDER:`; its picks were sensible in
  9/12, but the page cannot read them. In 6 of 12 upkeep tries it filed a wound on
  Wario that never happened; its three correct ones were "nothing to file".
- **Gemma:** also drops `ORDER:`, often writing the scene instead. Its upkeep misses
  were silent (nothing false filed).
- **Qwen 9B:** best at staging; upkeep sometimes filed false damage or conditions.
- **Replies (one reader's judgement):** Gemma strongest in character voice, though
  long. Qwen 9B shortest and most uneven. Coder more generic; it scattered nine
  colour tags through one reply and gave Wario a detonator he then demanded.
- **Lore book and recaps:** all three returned usable text; not scored for accuracy.
- With background AI on `lean` (the default) the page skips the director, staging and
  upkeep calls, so there the replies and recaps matter most.

Correction made while scoring: the first upkeep check passed the coder's three
"picked up the compass" replies although each also invented a wound. The table uses
the strict rule, now in the script.

**Not tested:** the Filing Desk (waiting on the user's go-ahead), the sheet audit,
the full page in a browser, long contexts.

## Files

- Created: this file; `tools/bench-chat-model.mjs` (the test, for the next model).
- Raw replies, git-ignored: `workflow/saves/model-tests/2026-12-27-chat-*.json`
  (their upkeep `pass` field predates the strict rule).
- No chat, campaign data or model setting was changed.
