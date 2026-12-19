"""Ask first, then clean, then proofread: the Filing Desk's guard rails around the writer.

1. `review(desk, notes, hints)` reads the notes and returns questions for the filer: names it
   cannot place (a nickname? a new character? a typo?), unlabelled lines, unclear words. Each
   name question carries candidate records from the archive, so the answer is a pick, not prose.
2. `apply_answers(desk, answers)` saves name answers as `aliases` on the chosen character, so
   the same nickname resolves on its own next time, and returns the answers as filer's hints.
3. `clean(desk, notes, answers_text)` fixes spelling and applies the answers to the notes
   themselves, keeping every line in order; a reply that adds or drops too much is refused.
4. `proofread(desk, text, notes, cast)` is a narrow second pass by another model on a written
   part: quotation marks, who says what, names, asides that step out of the story. An edit that
   changes the part too much, or loses quoted lines or the aside, is refused.

Code never trusts a model's reply blindly: every step falls back to the input it was given.
"""
from __future__ import annotations

import difflib
import re
from typing import Any

from desk_store import norm

MAX_QUESTIONS = 10
# short words that are not names, so "Dan" (3 letters) can match but "the" never does
COMMON = set("the and you are was his her him she they them for but not one two all any can had has "
             "who how why what when out off our its let lets get got see say said did yes now man men "
             "way new old too use guy boy day eye end far few big top try ask put run set sir hey "
             "more time then than from with this that have will into back door room next real fake "
             "here there were your just like what when well sure only send guild mages toad toads".split())
CLEAN_CHUNK = 5000          # chars of notes per clean-up call


def _words(text: str) -> int:
    return len(re.findall(r"\b[\w'’-]+\b", str(text or "")))


# ---------- 1. questions ----------
def relevant_cast(desk, notes: str, limit: int = 60) -> list[dict[str, Any]]:
    """Archive characters whose name or alias shares a word (4+ letters) with the notes."""
    toks = {t for t in norm(notes).split() if len(t) >= 3 and t not in COMMON}
    seen, out = set(), []
    for rec in desk.store.bundle("characters"):
        names = [rec.get("name") or ""] + list(rec.get("aliases") or [])
        if any(set(norm(n).split()) & toks for n in names) and rec.get("id") not in seen:
            seen.add(rec.get("id"))
            out.append({"id": rec["id"], "name": rec.get("name") or rec["id"], "title": rec.get("title") or "",
                        "aliases": list(rec.get("aliases") or [])})
    return out[:limit]


def candidates(desk, name: str, cast: list[dict[str, Any]], guess_id: str = "") -> list[dict[str, str]]:
    """Records a name might mean: the model's guess, the loose resolver's pick, near spellings and
    records sharing a word with it. Labelled with their title, so two Dans can be told apart."""
    index = desk._index("characters")
    picks: list[str] = []
    if guess_id:
        picks.append(guess_id)
    hit = desk._resolve(name, index)
    if hit:
        picks.append(hit["id"])
    key = set(t for t in norm(name).split() if len(t) >= 3)
    for rec in desk.store.bundle("characters"):          # "marc" for Marcus: a short form of a name on file
        if any(len(k) >= 4 and p.startswith(k) and len(p) - len(k) <= 2
               for k in key - COMMON for p in norm(rec.get("name")).split()):
            cast = cast + [{"id": rec["id"], "name": rec.get("name") or rec["id"], "title": rec.get("title") or ""}]
            picks.append(rec["id"])
    for c in cast:
        cn = norm(c["name"])
        if key & set(cn.split()) or difflib.SequenceMatcher(None, cn, norm(name)).ratio() >= 0.75:
            picks.append(c["id"])
    by_id = {c["id"]: c for c in cast}
    out, seen = [], set()
    for rid in picks:
        if rid in seen:
            continue
        seen.add(rid)
        rec = by_id.get(rid) or desk.store.get("characters", rid)
        if rec:
            out.append({"id": rid, "label": f"{rec.get('name') or rid} — {rec.get('title') or rid}"})
    return out[:5]


NOT_NAME = {"same", "you", "as", "is", "of", "my", "your", "me", "i", "we", "us", "it", "this", "that",
            "guild", "god", "gods", "up", "higher", "highers", "council", "order", "army", "people"}
TITLES = {"professor", "prof", "doctor", "dr", "sir", "lady", "lord", "mister", "mr", "captain", "parson",
          "the", "a", "fake", "other", "real", "guy", "man", "old", "young"}


def roster_hits(desk, notes: str) -> list[str]:
    """Words in the notes that are a near-spelling of a name on file ("pellinhost" for Pellinost,
    "marc" for Marcus), found in code: a small model's name list misses one-off mentions."""
    toks = norm(notes).split()
    vocab = sorted({t for t in toks if len(t) >= 4 and t not in COMMON})
    hits = []
    for rec in desk.store.bundle("characters"):
        for nm in [rec.get("name") or ""] + list(rec.get("aliases") or []):
            for part in norm(nm).split():
                if len(part) < 4 or part in TITLES or part in COMMON:
                    continue
                for t in vocab:
                    if t == part:
                        continue           # spelled right: resolved by the normal match
                    if t.rstrip("s") == part.rstrip("s"):
                        continue           # "toads" is the plural of a name word, not a misspelling
                    if (len(t) >= 6 and difflib.SequenceMatcher(None, t, part).ratio() >= 0.86) or \
                            (len(t) >= 4 and part.startswith(t) and len(part) - len(t) <= 2):
                        hits.append(t)
    return sorted(set(hits))


INTRO = re.compile(r"\b(?:my name|named|called|name's|i am|i'm)\b", re.I)


def introduced_names(notes: str) -> list[str]:
    """Names given in dialogue, even when the notes break the line: "my name / he opens the
    window / is halk eyes". Only the first words after "is" on one of the next three lines."""
    lines = [l.strip() for l in str(notes).splitlines()]
    out = []
    for i, line in enumerate(lines):
        if not re.search(r"\bmy name\b|\bnamed\b|\bcalled\b", line, re.I):
            continue
        same = re.search(r"\b(?:my name is|named|called)\s+([a-z][a-z'-]+(?: [a-z][a-z'-]+)?)\s*$", line, re.I)
        if same:
            out.append(same.group(1))
            continue
        for nxt in lines[i + 1:i + 4]:
            m = re.match(r"^is\s+([a-z][a-z'-]+(?: [a-z][a-z'-]+)?)\s*[.!]*$", nxt, re.I)
            if m:
                out.append(m.group(1))
                break
    return [n for n in out if not set(norm(n).split()) & (NOT_NAME | COMMON)]


def name_list(desk, notes: str) -> list[str]:
    reply = desk.ask("List every person or creature named in these session notes, one per line, exactly as "
                     "written there (keep misspellings and lower case). Include names mentioned only once, "
                     "nicknames, and names introduced in dialogue ('my name is ...'). Names only, no "
                     f"commentary.\n\nNOTES:\n{notes[:CLEAN_CHUNK * 2]}", 400, role="reader")
    out = []
    for line in str(reply).splitlines():
        nm = re.sub(r"^[\s\-*•\d.)]+", "", line).strip().strip("\"'“”")
        if nm and len(nm) <= 40 and len(nm.split()) <= 3 and not set(norm(nm).split()) & NOT_NAME:
            out.append(nm)
    return out


def review(desk, notes: str, hints: str = "") -> dict[str, Any]:
    """Questions for the filer before anything is written."""
    cast = relevant_cast(desk, notes)
    roster = "\n".join(f"- {c['id']}: {c['name']}" + (f" ({c['title']})" if c["title"] else "")
                       + (f", also called {', '.join(c['aliases'])}" if c["aliases"] else "") for c in cast)
    reply = desk.ask_json(
        "Read these session notes before they are filed and list what you are NOT sure about. JSON: "
        '{"names": [{"name": the name exactly as written in the notes, "guessId": the roster id you think it '
        'is, or "" if new or unsure, "sure": true only if it is plainly that roster character}], '
        '"questions": [{"kind": "speaker"|"meaning", "about": the words in question, "question": a short '
        'question for the filer, "guess": your best answer}]}.\n'
        "- names: EVERY person named in the notes, however misspelled, abbreviated or lower-case (a name "
        "that appears once counts), including nicknames and titles such as 'professor X'. Names go here, "
        "never in questions.\n"
        "- questions: only lines whose speaker is unclear, and words that could plausibly mean two "
        "different things. Do NOT ask about ordinary spelling mistakes — they are fixed without asking. "
        f"At most {MAX_QUESTIONS}; do not ask what the notes make plain.\n"
        f"ARCHIVE ROSTER (characters already on file):\n{roster or '- (none matched)'}\n"
        + (f"Filer's notes: {hints}\n" if hints else "") + f"\nSESSION NOTES:\n{notes[:CLEAN_CHUNK * 2]}",
        1800, role="reader")
    index = desk._index("characters")
    questions: list[dict[str, Any]] = []
    named = [n for n in reply.get("names") or [] if isinstance(n, dict)]
    have = {norm(n.get("name")) for n in named}
    for extra in name_list(desk, notes) + introduced_names(notes) + roster_hits(desk, notes):
        if norm(extra) not in have and not any(norm(extra) in h.split() or h in norm(extra).split() for h in have if h):
            named.append({"name": extra, "guessId": "", "sure": False})
            have.add(norm(extra))
    for n in named:
        if not isinstance(n, dict):
            continue
        name = str(n.get("name") or "").strip()
        if not name or all(t in TITLES for t in norm(name).split()):
            continue                       # "the professor" alone is not a name to place
        exact = index.get(norm(name))
        guess = str(n.get("guessId") or "").strip()
        if exact and (not guess or guess == exact.get("id")):
            continue                       # on file under exactly this name or alias
        if any(q.get("about", "").lower() == name.lower() for q in questions):
            continue
        opts = candidates(desk, name, cast, guess)
        questions.append({"kind": "name", "about": name,
                          "question": f"Who is “{name}”? Pick the character on file, or say it is someone new.",
                          "guess": guess if any(o["id"] == guess for o in opts) else (opts[0]["id"] if opts and n.get("sure") else ""),
                          "options": opts})
    for q in reply.get("questions") or []:
        about = str(q.get("about") or "").strip() if isinstance(q, dict) else ""
        if about and len(about.split()) <= 3 and q.get("kind") != "speaker" and \
                not any(x.get("about", "").lower() == about.lower() for x in questions):
            opts = candidates(desk, about, cast)
            if opts and desk._resolve(about, index):
                questions.append({"kind": "name", "about": about, "question": f"Who is “{about}”? Pick the "
                                  "character on file, or say it is someone new.", "guess": "", "options": opts})
                continue
        if q.get("kind") == "typo" or str(q.get("guess") or "").lower().startswith(("typo", "misspell")):
            continue                       # spelling is the clean-up's job, not the filer's
        if isinstance(q, dict) and q.get("question") and len(questions) < MAX_QUESTIONS + 6:
            questions.append({"kind": str(q.get("kind") or "meaning"), "about": str(q.get("about") or ""),
                              "question": str(q["question"]), "guess": str(q.get("guess") or "")})
    return {"questions": questions, "cast": [{"id": c["id"], "name": c["name"]} for c in cast]}


# ---------- 2. answers ----------
def apply_answers(desk, answers: list[dict[str, Any]]) -> str:
    """Save name answers as aliases and turn every answer into a line of filer's hints."""
    lines = []
    for a in answers or []:
        about, ans = str(a.get("about") or "").strip(), str(a.get("answer") or "").strip()
        if a.get("kind") == "name":
            rid = str(a.get("id") or "").strip()
            rec = desk.store.get("characters", rid) if rid and rid != "new" else None
            if rec:
                lines.append(f"“{about}” is {rec.get('name')} (already on file{', ' + ans if ans else ''}).")
                if norm(about) != norm(rec.get("name")) and norm(about) not in map(norm, rec.get("aliases") or []):
                    rec = {**rec, "aliases": list(rec.get("aliases") or []) + [about]}
                    desk.store.upsert("characters", rec, desk.store.shard_of("characters", rid))
                    desk.notes.append(f"alias saved: “{about}” → {rid}")
                desk.aliases[norm(about)] = rec
            elif rid == "new":
                lines.append(f"“{about}” is a new character{': ' + ans if ans else ''}.")
            elif ans:
                lines.append(f"“{about}”: {ans}")
        elif ans:
            lines.append(f"{a.get('question') or about} — {ans}")
    return "\n".join(f"- {l}" for l in lines)


# ---------- 3. clean the notes ----------
def clean(desk, notes: str, answers_text: str = "") -> str:
    """Spelling fixed, answers applied, every line kept. Lines go out numbered and come back by
    number, so a model that merges or drops lines cannot lose any: a missing number keeps the
    original line. A chunk whose reply is mostly unusable stays as written."""
    src = [l.strip() for l in str(notes).splitlines() if l.strip()]
    chunks, buf, size = [], [], 0
    for i, line in enumerate(src, 1):
        if size + len(line) > CLEAN_CHUNK and buf:
            chunks.append(buf)
            buf, size = [], 0
        buf.append((i, line))
        size += len(line) + 6
    if buf:
        chunks.append(buf)
    out = dict(enumerate(src, 1))
    for n, chunk in enumerate(chunks, 1):
        desk.emit("step", f"cleaning the notes {n}/{len(chunks)}")
        numbered = "\n".join(f"{i}| {line}" for i, line in chunk)
        reply = desk.ask(
            "Clean these numbered session-note lines for filing. Fix spelling and punctuation and write names as "
            "the filer's answers give them. Every line that is spoken dialogue MUST start with the speaker's "
            "name and a colon ('Dan: ...'); work the speaker out from the lines around it (a question and its "
            "answer are usually two different people; 'dan says' at the end names Dan). Action lines get no "
            "label. If you truly cannot tell, write '?: '. In "
            "dialogue fix spelling only: keep the speaker's word choice, run-ons and awkward phrasing — how a "
            "character talks is part of who they are. Same meaning, nothing added, nothing summarised.\n"
            "Return EVERY line on its own line with its number, exactly as 'N| cleaned text', in the same "
            "order, one output line per input line. Nothing else.\n"
            + (f"\nTHE FILER'S ANSWERS (follow them):\n{answers_text}\n" if answers_text else "")
            + f"\nLINES:\n{numbered}", max(700, int(len(numbered) / 2.4)), role="reader")
        got = {}
        for m in re.finditer(r"(?m)^\s*(\d+)\s*[|:.)]\s*(.+?)\s*$", str(reply)):
            got[int(m.group(1))] = m.group(2)
        good = 0
        for i, line in chunk:
            new = got.get(i)
            if new and 0.6 <= _words(new) / max(1, _words(line)) <= 1.8:
                out[i] = new
                good += 1
        if good < len(chunk) * 0.6:
            desk.notes.append(f"clean-up of notes part {n} mostly unusable ({good}/{len(chunk)} lines) — kept as written")
            for i, line in chunk:
                out[i] = line
        elif good < len(chunk):
            desk.notes.append(f"clean-up of notes part {n}: {len(chunk) - good} line(s) kept as written")
    return "\n".join(out[i] for i in sorted(out)) + "\n"


# ---------- 4. proofread a written part ----------
_QUOTE_OPEN_MISSING = re.compile(r"^(?![“\"*>#-])([A-Z][^“”\n]{1,200}?[,.!?—–-]+”)")


def fix_quotes(text: str) -> str:
    """A paragraph that closes a quote it never opened ("We are here,” Dan said.) gets its “."""
    paras = str(text).split("\n\n")
    return "\n\n".join(_QUOTE_OPEN_MISSING.sub(r"“\1", p) if p.count("”") > p.count("“") else p
                       for p in paras)


def _quotes(text: str) -> int:
    return len(re.findall(r"“[^”]+”|\"[^\"]+\"", text))


def _quote_set(text: str) -> set[str]:
    return {norm(q) for q in re.findall(r"“([^”]+)”|\"([^\"]+)\"", text) for q in [q[0] or q[1]] if norm(q)}


def _lost_quotes(before: str, after: str) -> list[str]:
    """Distinct spoken lines in `before` with no close match in `after` (a removed duplicate is fine)."""
    have = _quote_set(after)
    return [q for q in _quote_set(before)
            if not any(q in h or h in q or difflib.SequenceMatcher(None, q, h).ratio() >= 0.7 for h in have)]


def _aside(text: str) -> str:
    m = re.search(r"(?ms)^\*WAH!.*?(?=\n\n|\Z)", text)
    return m.group(0) if m else ""


def proofread(desk, text: str, notes: str, cast: str) -> str:
    """The editor names fixes; code applies them. The writer's prose is never rewritten wholesale:
    each fix must quote text that occurs exactly once, and is small."""
    text = fix_quotes(text)
    reply = desk.ask_json(
        "You are proofreading one part of an archive article against the notes it was written from. Do NOT "
        "rewrite it. List only the mistakes, each as an exact quote from the part and its replacement. JSON: "
        '{"fixes": [{"find": exact text copied from THE PART (a phrase or one sentence, unique), "replace": '
        'the corrected text, "why": a few words}]}. Mistakes to fix:\n'
        "- a spoken line given to the wrong person (check the 'Name:' labels in the notes) — change the "
        "attribution words around it, e.g. 'Morag said dryly' -> 'Dan said';\n"
        "- narration written as a spoken quote, or a quote with no quotation marks;\n"
        "- an event that contradicts the notes (who found what, where it came from, what happened first);\n"
        f"- character names not written as in the cast: {cast};\n"
        "- spelling outside quotes (inside quotes keep the speaker's own phrasing, fix spelling only);\n"
        "- a '*WAH!' aside longer than 70 words, or about notes, typos, players or the filing, or where "
        "Waluigi says 'us'/'we' about the party: replace the WHOLE aside paragraph with a 40-70 word jab at "
        "what a character just did, opening '*WAH!' and wrapped in single asterisks.\n"
        "Everything else — description, pacing, imagery — stays exactly as written. No fixes needed: "
        '{"fixes": []}.\n\n'
        f"THE NOTES THIS PART COMES FROM:\n{notes}\n\nTHE PART:\n{text}",
        1600, role="editor")
    fixes = reply.get("fixes") if isinstance(reply, dict) else None
    out, applied, skipped = text, 0, 0
    for f in fixes or []:
        if not isinstance(f, dict):
            continue
        find, new = str(f.get("find") or ""), str(f.get("replace") or "")
        is_aside = find.lstrip().startswith("*WAH!")
        if not find or find == new or out.count(find) != 1 or (len(find) > 400 and not is_aside) \
                or (len(new) > len(find) * 1.8 + 40):
            skipped += 1
            continue
        out = out.replace(find, new, 1)
        applied += 1
    out = fix_quotes(out)
    # a quote may only disappear through a fix that named it (narration wrongly quoted, a duplicate)
    named = " ".join(norm(str(f.get("find") or "")) for f in fixes or [] if isinstance(f, dict))
    lost = [q for q in _lost_quotes(text, out) if q not in _quote_set(_aside(text)) and q not in named]
    body_ratio = _words(out.replace(_aside(out), "")) / max(1, _words(text.replace(_aside(text), "")))
    if lost or body_ratio < 0.85 or ("*WAH!" in text and "*WAH!" not in out):
        desk.notes.append(f"proofread fixes refused (would lose: {'; '.join(lost)[:120] or '-'}, "
                          f"{body_ratio:.2f}x words) — kept the writer's text")
        desk.last_refused = out
        return text
    desk.notes.append(f"proofread: {applied} fix(es) applied" + (f", {skipped} skipped (not found once in the text)" if skipped else ""))
    desk.last_fixes = fixes
    return out
