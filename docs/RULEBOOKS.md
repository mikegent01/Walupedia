# Rulebooks — the shared codex page

Every in-world rulebook (the Mages' Guild Codex, the Iron Legion Field
Regulations, any new one) is shown by one page: `codex.html?book=<id>`.
`mages-code.html` is now a redirect to `codex.html?book=mages`.

## A book is one registry entry

`Reputation-Matrix2/data/laws/books.json` lists the books. Each entry gives:

| Field | What it is |
|---|---|
| `id`, `title`, `short`, `tabTitle` | Names; `id` is the `?book=` value (kebab-case) |
| `data` | The book: `{meta, parts[], sections[{cite, part, title, brief, body[{heading, text}]}]}` |
| `forms` | `{meta, forms[{id, cite, title, fee, authority, description, instructions, fields[]}]}` |
| `theme` | A CSS file of `:root` colour/font variables in `app/styles/systems/codex-themes/` |
| `formPrefix` | Form ids look like `<prefix>-<cite without dot><letter>`, e.g. `IL-5002A` |
| `cover`, `back`, `searchExamples` | Reader cover text, breadcrumb link, search hints |
| `generator` | `outline`, `progress`, `loreHint`, `browse[]`, optional `voice` for the LM Studio generator |

Layout is shared (`codex-book.css`, `codex-tools.css`); a theme only changes
variables. Never hand-edit a book's `data` file to add pages — use the generator.

## Page features

- **Search** (`codex-search.js`) ranks paragraphs, not sections: question words
  are dropped, statute synonyms added (arrest → detention/confiscation…), title
  hits and full coverage rewarded. Forms are indexed too. Add synonyms to `SYN`.
- **Ask** (`codex-ask.js`) sends the 8 best passages to LM Studio
  (`127.0.0.1:1234`, CORS on) and links the § cites in the answer. Without LM
  Studio it shows the passages. Model and address: Ask → AI settings.
- **Forms** (`codex-forms.js`) check fields as you type, keep drafts in the
  browser, stamp a filed copy (kept locally, never sent) and print.
- **Books** (`codex-books.js`): switcher, and — only when served by `start.py` —
  "＋ New book" and "Fill with AI", which call the server routes below.

## Generating (local LM Studio)

```bash
python tools/gen-rulebook.py --book iron-legion --status
python tools/gen-rulebook.py --book iron-legion --count 66 --model google/gemma-4-12b-qat
python tools/gen-rulebook.py --book iron-legion --overnight --target 300
python tools/gen-mages-forms.py --book iron-legion --discover              # list sections that need a form
python tools/gen-mages-forms.py --book iron-legion --generate --all --discover
python tools/gen-rulebook.py --new-book harbour-code --title "Rogueport Harbour Code" --brief "dock dues, berths, smuggling" [--blank]
```

`gen-rulebook.py` forwards to `gen-mages-guild-code.py --book <id>`; without
`--book` the Mages generator behaves exactly as before. Each page is drafted
with the related pages already filed in the same book as context, so a book
builds on itself. `--new-book` (also `tools/rulebook_newbook.py:create_book`)
drafts the registry entry, theme and outline from the brief and archive cards,
validates every piece, falls back to a template, and creates the data file.

## Server routes (`start.py`)

| Route | Does |
|---|---|
| `GET /api/codex/status` | `{ok, lm, books}` |
| `POST /api/codex/new-book` | `{id, title, short?, brief?, sources?, blank?}` → writes entry, theme, outline, data |
| `POST /api/codex/fill` | `{book, count?, model?}` → runs `gen-rulebook.py` in the background |
| `GET /api/codex/fill?book=` | `{running, log_tail}` |

Writes are localhost-only and must be JSON from the server's own pages.
Tests: `python tools/tests/test-rulebook-generator.py`.
