#!/usr/bin/env python3
"""Create a new rulebook for codex.html?book=<id> — drafted by LM Studio or blank.

One call writes everything a book needs and registers it:

  Reputation-Matrix2/data/laws/<id>.json            book data (all slots reserved)
  Reputation-Matrix2/data/laws/<id>-forms.json      empty forms registry
  Reputation-Matrix2/data/laws/<id>-outline.json    parts + slots (table of contents)
  Reputation-Matrix2/app/styles/systems/codex-themes/<id>.css   :root palette only
  Reputation-Matrix2/data/laws/books.json           entry appended (existing text untouched)

The progress file (<id>-progress.json) is written later by the generator.

Used by `tools/gen-rulebook.py --new-book` and by start.py's
POST /api/codex/new-book. Import and call ``create_book(**opts)``.
If LM Studio is down (or ``blank=True``) every piece falls back to a sensible
template, so the call always produces a working, empty book.
"""
from __future__ import annotations

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

ROOT = Path(__file__).resolve().parents[1]
# Paths below are recomputed from ROOT inside create_book() so tests can point
# ROOT at a temporary copy.
LAWS_REL = "Reputation-Matrix2/data/laws"
THEMES_REL = "Reputation-Matrix2/app/styles/systems/codex-themes"
DEFAULT_BASE_URL = "http://127.0.0.1:1234/v1"

ID_RE = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
CITE_RE = re.compile(r"^\d+\.\d+$")
PREFIX_RE = re.compile(r"^[A-Z]{2,3}$")
COLOR_RE = re.compile(
    r"^(#[0-9a-fA-F]{3}|#[0-9a-fA-F]{4}|#[0-9a-fA-F]{6}|#[0-9a-fA-F]{8}"
    r"|rgba?\(\s*[\d.]+%?\s*,\s*[\d.]+%?\s*,\s*[\d.]+%?\s*(,\s*[\d.]+%?\s*)?\)"
    r"|hsla?\(\s*[\d.]+(deg)?\s*,\s*[\d.]+%\s*,\s*[\d.]+%\s*(,\s*[\d.]+%?\s*)?\))$"
)
FONT_RE = re.compile(r"^[A-Za-z0-9 ,'\"\-]{2,160}$")

THEME_VARS = [
    "--bg", "--paper", "--paper-shade", "--ink", "--border", "--accent", "--accent-deep",
    "--accent-light", "--meta", "--kicker", "--chrome-text", "--chrome-muted", "--chrome-line",
    "--chrome-hover", "--form", "--form-light", "--form-tint", "--body-font",
]
DEFAULT_THEME = {
    "--bg": "#1c1a17",
    "--paper": "#f3efe6",
    "--paper-shade": "#e4ddcf",
    "--ink": "#1f1b16",
    "--border": "#b8a98c",
    "--accent": "#2f5d7c",
    "--accent-deep": "#1f4259",
    "--accent-light": "#a9c7dc",
    "--meta": "#5a5045",
    "--kicker": "#2f5d7c",
    "--chrome-text": "#ece8e1",
    "--chrome-muted": "#a8a196",
    "--chrome-line": "#34302a",
    "--chrome-hover": "#2a2722",
    "--form": "#5b4a1f",
    "--form-light": "#a8904a",
    "--form-tint": "#f6f1e2",
    "--body-font": "Georgia, 'Times New Roman', serif",
}
ROMAN = ["0", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV"]


class BookError(ValueError):
    """A request that must be refused (bad id, duplicate, bad source path)."""


# ---------------------------------------------------------------- helpers

def _paths(root: Path, book_id: str) -> dict[str, str]:
    laws = f"{LAWS_REL}/{book_id}"
    return {
        "data": f"{laws}.json",
        "forms": f"{laws}-forms.json",
        "outline": f"{laws}-outline.json",
        "progress": f"{laws}-progress.json",
        "theme": f"{THEMES_REL}/{book_id}.css",
    }


def initials(title: str, n: int = 3) -> str:
    words = [w for w in re.split(r"[^A-Za-z]+", title) if w and w.lower() not in {"of", "the", "and", "for", "a", "an"}]
    s = "".join(w[0] for w in words).upper()
    if len(s) < 2:
        s = (re.sub(r"[^A-Za-z]", "", title).upper() + "XX")[:2]
    return s[:n]


def lm_available(base_url: str = DEFAULT_BASE_URL, timeout: float = 3) -> list[str]:
    try:
        with urllib.request.urlopen(base_url.rstrip("/") + "/models", timeout=timeout) as r:
            return [m.get("id") for m in json.loads(r.read().decode()).get("data") or [] if m.get("id")]
    except Exception:
        return []


def _chat_json(base: str, model: str, system: str, user: str, timeout: int, max_tokens: int = 3000) -> dict | None:
    """One JSON object from LM Studio, or None. Tries json mode, then plain."""
    for json_mode in (True, False):
        payload = {
            "model": model, "temperature": 0.4, "max_tokens": max_tokens,
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
        }
        if json_mode:
            payload["response_format"] = {"type": "json_object"}
        try:
            req = urllib.request.Request(base.rstrip("/") + "/chat/completions", data=json.dumps(payload).encode(),
                                         headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                raw = json.loads(r.read().decode())["choices"][0]["message"]["content"]
        except urllib.error.HTTPError as e:
            if e.code == 400 and json_mode:
                continue
            return None
        except Exception:
            return None
        raw = re.sub(r"<think>.*?</think>", "", raw or "", flags=re.S).strip()
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)
        m = re.search(r"\{.*\}", raw, flags=re.S)
        if not m:
            continue
        try:
            obj = json.loads(m.group(0))
        except json.JSONDecodeError:
            continue
        if isinstance(obj, dict):
            return obj
    return None


def _clean(s, limit: int = 300) -> str:
    s = re.sub(r"\s+", " ", str(s or "")).strip()
    # no markup in cover text except the <br> the cover uses
    s = re.sub(r"<(?!br\s*/?>)[^>]*>", "", s)
    return s[:limit]


def _no_gm(text: str) -> str:
    """Rule zero: the GM's name never appears in generated content."""
    return re.sub(r"\bmike\b", "the archivist", text, flags=re.I)


# ---------------------------------------------------------------- templates

def blank_entry(book_id: str, title: str, short: str | None, brief: str | None, root: Path) -> dict:
    short = short or ".".join(initials(title, 4)) + "."
    p = _paths(root, book_id)
    lines = title.split(" ")
    half = max(1, len(lines) // 2)
    title_html = " ".join(lines[:half]) + ("<br>" + " ".join(lines[half:]) if len(lines) > 1 else "")
    hint = title
    voice = (
        f"You are a clerk writing the bound volume \"{title}\" ({short}), not a bullet list.\n\n"
        "Each answer is ONE topic written as 1 or 2 pages of continuous rule-book prose (about 350–700 words). "
        "Paragraphs. Cross-references like § 1.6. Shall/may. Who decides, who signs, and what happens to anyone who does not.\n"
        "If a rule is already filed, write \"see § 1.6\" and move on. Do not reprint the front matter inside a later catchline.\n\n"
        "Cross-reference rule: every page MUST contain 2–4 explicit citations to other filed sections in the form "
        "\"see § X.Y\" or \"under § X.Y\". A page with zero § cites will be rejected.\n"
        f"When a procedure needs paperwork, name the form as \"Form {initials(title)}-<number><letter>\".\n\n"
        "Output format:\nPAGE Title of this topic\nThen paragraphs. Blank line between paragraphs. No JSON. No chat.\n\n"
        "Use ARCHIVE CARDS when they fit: real people, places and events beat invented ones. Never name players or the game master.\n"
        "If you need one fact: NEED: short query — then wait; do not stop the page early.\n"
    )
    return {
        "id": book_id,
        "title": title,
        "short": short,
        "tabTitle": f"{title} — {short}",
        "data": p["data"],
        "forms": p["forms"],
        "theme": p["theme"],
        "storageKey": book_id,
        "formPrefix": initials(title),
        "back": {"label": "← Cultures & Laws", "href": "index.html#/cultures"},
        "cover": {
            "sigil": "◆ ◇ ◆",
            "volume": f"{short} · Volume I",
            "titleHtml": title_html,
            "subtitle": _clean(brief or f"The working compilation of {title}", 160),
            "issuerHtml": "Office of the Registrar",
            "motto": "“Read the definitions first.”",
            "edition": "Working Edition · Read in Order",
        },
        "searchExamples": ["definitions", "penalties", "§ 1.1"],
        "generator": {
            "outline": p["outline"],
            "progress": p["progress"],
            "loreHint": hint,
            "voice": voice,
            "browse": [],
        },
    }


def blank_outline(title: str, brief: str | None) -> dict:
    parts = [
        ("front", "Front Matter — Title, Authority, and Persons Bound", "Start here. This is page 1."),
        ("part_i", "Organization and Who May Speak for It", ""),
        ("part_ii", "Membership, Admission, and Standing", ""),
        ("part_iii", "Duties, Conduct, and Prohibited Acts", ""),
        ("part_iv", "Procedure, Records, and Filings", ""),
        ("part_v", "Disputes, Hearings, and Appeals", ""),
        ("part_vi", "Penalties and the Schedule of Consequences", ""),
    ]
    slots_by_part = {
        "front": [("Short Title and Citation", f"This compilation is {title}. State how it is cited and who may cite it."),
                  ("Issuing Authority", "Who issues these rules and on whose authority."),
                  ("How to Read This Book", "Shall, may, must, reserved, see also. A reader who skips definitions is still bound."),
                  ("Persons Bound", "Everyone the rules reach, and the edges of that reach."),
                  ("Definitions", "The terms every later section relies on.")],
        "part_i": [("Officers and Their Offices", "Who holds which office and what each may decide."),
                   ("Seals and Authentication", "How a document is proved genuine."),
                   ("Delegation and Deputies", "When authority may be handed down, and when it may not.")],
        "part_ii": [("Admission", "How a person comes under these rules. Application and approval."),
                    ("Standing and Ranks", "Grades of standing and how they change."),
                    ("Leaving and Expulsion", "Resignation, removal, and what is owed on the way out.")],
        "part_iii": [("General Duties", "The duties every person bound owes."),
                     ("Prohibited Acts", "What may never be done, and why."),
                     ("Conflicts of Duty", "When two rules pull different ways.")],
        "part_iv": [("Filings and Applications", "How to apply, what to file, and where it goes."),
                    ("Registers and Records", "What is recorded, by whom, and who may read it."),
                    ("Notices and Deadlines", "How notice is given and how time is counted.")],
        "part_v": [("Complaints and Reports", "How a breach is reported."),
                   ("Hearings", "Who hears a matter and how."),
                   ("Appeals", "Where a decision may be appealed and how.")],
        "part_vi": [("General Principles of Penalty", "Proportion, example and mercy."),
                    ("Schedule of Minor Penalties", "Fines, duties and warnings."),
                    ("Schedule of Major Penalties", "Removal, confinement and worse."),
                    ("Records of Penalty", "Every penalty is entered and reported.")],
    }
    out_parts, slots = [], []
    for i, (pid, ptitle, blurb) in enumerate(parts):
        out_parts.append({"id": pid, "roman": ROMAN[i], "title": ptitle, "blurb": blurb})
        major = 1 if i == 0 else i * 100
        for j, (stitle, sbrief) in enumerate(slots_by_part[pid], start=1):
            slot = {"cite": f"{major}.{j}", "part": pid, "title": stitle}
            if pid == "front":
                slot["kind"] = "intro"
            slot["brief"] = sbrief
            slots.append(slot)
    note = "Book order. The generator fills these slots in this sequence. Do not shuffle."
    if brief:
        note += " Scope: " + _clean(brief, 400)
    return {"note": note, "parts": out_parts, "slots": slots}


def theme_css(title: str, palette: dict) -> str:
    lines = [f"/* {title} theme — generated by tools/rulebook_newbook.py. Variables only. */", ":root {"]
    for k in THEME_VARS:
        lines.append(f"  {k}: {palette[k]};")
    lines.append("}")
    return "\n".join(lines) + "\n"


# ---------------------------------------------------------------- validation

def valid_palette(raw) -> dict:
    """Merge model output over the default palette; drop anything not a colour/font."""
    pal = dict(DEFAULT_THEME)
    if not isinstance(raw, dict):
        return pal
    for k in THEME_VARS:
        v = raw.get(k, raw.get(k.lstrip("-")))
        if not isinstance(v, str):
            continue
        v = v.strip().rstrip(";").strip()
        if k == "--body-font":
            if FONT_RE.match(v):
                pal[k] = v
        elif COLOR_RE.match(v):
            pal[k] = v
    return pal


def valid_outline(raw, title: str, brief: str | None) -> dict:
    """Accept a model outline only if it is structurally sound; else the blank one."""
    try:
        parts = raw["parts"]
        slots = raw["slots"]
        if not (isinstance(parts, list) and isinstance(slots, list) and 2 <= len(parts) <= 16):
            raise ValueError("parts")
        out_parts, ids = [], set()
        for i, p in enumerate(parts):
            pid = re.sub(r"[^a-z0-9_]", "_", str(p.get("id") or "").lower()) or f"part_{i}"
            if pid in ids:
                raise ValueError("dup part")
            ids.add(pid)
            out_parts.append({"id": pid, "roman": _clean(p.get("roman") or ROMAN[min(i, len(ROMAN) - 1)], 8),
                              "title": _no_gm(_clean(p.get("title"), 140)) or f"Part {i}",
                              "blurb": _no_gm(_clean(p.get("blurb"), 200))})
        out_slots, cites = [], set()
        for s in slots:
            cite = str(s.get("cite") or "").strip().lstrip("§ ").strip()
            part = re.sub(r"[^a-z0-9_]", "_", str(s.get("part") or "").lower())
            stitle = _no_gm(_clean(s.get("title"), 140))
            if not CITE_RE.match(cite) or cite in cites or part not in ids or not stitle:
                continue
            cites.add(cite)
            slot = {"cite": cite, "part": part, "title": stitle}
            if part == out_parts[0]["id"]:
                slot["kind"] = "intro"
            slot["brief"] = _no_gm(_clean(s.get("brief"), 300))
            out_slots.append(slot)
        if not 20 <= len(out_slots) <= 60:
            raise ValueError(f"{len(out_slots)} slots")
        note = "Book order. The generator fills these slots in this sequence. Do not shuffle."
        if brief:
            note += " Scope: " + _clean(brief, 400)
        return {"note": note, "parts": out_parts, "slots": out_slots}
    except Exception:
        return blank_outline(title, brief)


def merge_entry(base: dict, raw) -> dict:
    """Overlay safe model fields on the blank entry. Paths/ids are never taken from the model."""
    e = json.loads(json.dumps(base))
    if not isinstance(raw, dict):
        return e
    cov = raw.get("cover") if isinstance(raw.get("cover"), dict) else {}
    for k, lim in (("sigil", 24), ("volume", 60), ("titleHtml", 120), ("subtitle", 200),
                   ("issuerHtml", 120), ("motto", 160), ("edition", 80)):
        v = _no_gm(_clean(cov.get(k), lim))
        if v:
            e["cover"][k] = v
    ex = raw.get("searchExamples")
    if isinstance(ex, list):
        ex = [_no_gm(_clean(x, 40)) for x in ex if isinstance(x, str) and x.strip()][:6]
        if ex:
            e["searchExamples"] = ex
    pref = str(raw.get("formPrefix") or "").strip().upper()
    if PREFIX_RE.match(pref):
        e["formPrefix"] = pref
    gen = e["generator"]
    gen_raw = raw.get("generator") if isinstance(raw.get("generator"), dict) else {}
    voice = raw.get("voice") or gen_raw.get("voice")
    if isinstance(voice, str) and 200 <= len(voice) <= 4000 and "PAGE" in voice:
        gen["voice"] = _no_gm(voice.strip()) + "\n"
    hint = raw.get("loreHint") or gen_raw.get("loreHint")
    if isinstance(hint, str) and 2 <= len(hint.strip()) <= 60:
        gen["loreHint"] = _no_gm(hint.strip())
    return e


# ---------------------------------------------------------------- LLM drafting

ENTRY_SYSTEM = """You design a new in-world rulebook for a tabletop campaign encyclopedia. Output STRICT JSON only.
{
  "cover": {"sigil": "3-5 unicode glyphs", "volume": "SHORT · Volume I", "titleHtml": "Title with one <br>", "subtitle": "one line",
            "issuerHtml": "Issuing office<br>Desk", "motto": "“a dry one-line motto”", "edition": "e.g. Field Edition · Read in Order"},
  "searchExamples": ["4 short search terms a reader would type"],
  "formPrefix": "2-3 capital letters for form ids",
  "loreHint": "2-4 words that find this organisation in the archive",
  "voice": "System prompt (300-1200 chars) for the clerk who writes the pages: who they are, tone, 350-700 words per page, MUST cite 2-4 other sections as 'see § X.Y', names forms as 'Form <PREFIX>-<number><letter>', output starts with 'PAGE Title' then paragraphs, never names players or the game master.",
  "theme": {"--bg": "#hex", "--paper": "#hex", "--paper-shade": "#hex", "--ink": "#hex", "--border": "#hex", "--accent": "#hex",
            "--accent-deep": "#hex", "--accent-light": "#hex", "--meta": "#hex", "--kicker": "#hex", "--chrome-text": "#hex",
            "--chrome-muted": "#hex", "--chrome-line": "#hex", "--chrome-hover": "#hex", "--form": "#hex", "--form-light": "#hex",
            "--form-tint": "#hex", "--body-font": "CSS font stack"}
}
--bg/--chrome-* are the dark page chrome; --paper/--ink the readable page (keep strong contrast). No markdown, no commentary."""

OUTLINE_SYSTEM = """You write the table of contents of an in-world rulebook. Output STRICT JSON only.
{
  "parts": [{"id": "front", "roman": "0", "title": "Front Matter — ...", "blurb": "Start here. This is page 1."},
            {"id": "part_i", "roman": "I", "title": "...", "blurb": ""}, ...],
  "slots": [{"cite": "1.1", "part": "front", "title": "Short Title and Citation", "brief": "1-2 sentences: what this section must say"}, ...]
}
Rules: 6-11 parts. 30-55 slots in book order. Front matter cites are 1.1, 1.2, ...; Part I uses 100.1, 100.2, ...; Part II 200.x; Part III 300.x and so on.
Front matter covers short title, authority, how to read, persons bound, definitions. End with a penalties part.
Use real names, places and events from ARCHIVE CARDS and SOURCES when they fit. Never name players or the game master. No markdown."""


def _context(title: str, brief: str | None, sources: list[Path], root: Path) -> str:
    bits = []
    try:
        import lore_search
        q = f"{title} {brief or ''}"
        bits.append("ARCHIVE CARDS:\n" + lore_search.format_cards(lore_search.search(q, k=12)))
    except Exception as e:  # archive search is a nice-to-have
        bits.append(f"(archive search unavailable: {e})")
    for p in sources:
        try:
            text = p.read_text(encoding="utf-8", errors="replace")
        except OSError:
            continue
        rel = p.relative_to(root).as_posix() if p.is_relative_to(root) else p.name
        bits.append(f"SOURCE {rel}:\n{text[:2500]}")
    return "\n\n".join(bits)[:9000]


# ---------------------------------------------------------------- registry append

def append_entry(books_path: Path, entry: dict) -> None:
    """Append one entry to books.json without reformatting the existing text."""
    text = books_path.read_text(encoding="utf-8")
    reg = json.loads(text)
    if any(b.get("id") == entry["id"] for b in reg.get("books") or []):
        raise BookError(f"book '{entry['id']}' already exists")
    block = json.dumps(entry, indent=2, ensure_ascii=False)
    block = "\n".join("    " + ln for ln in block.splitlines())
    m = re.search(r"\n(\s*)\]\s*\n\}\s*$", text)
    if not m:
        raise BookError("books.json does not end with the books array; not touching it")
    head = text[:m.start()].rstrip()
    if head.endswith("["):
        new = head + "\n" + block + text[m.start():]
    else:
        new = head + ",\n" + block + text[m.start():]
    reg2 = json.loads(new)  # must still parse, and contain the new id
    if [b.get("id") for b in reg2["books"]][-1] != entry["id"]:
        raise BookError("append check failed")
    books_path.write_text(new, encoding="utf-8", newline="\n")


# ---------------------------------------------------------------- init

def init_data(entry: dict, outline: dict) -> dict:
    """The same skeleton gen-mages-guild-code.py --init writes: every slot reserved."""
    cover = entry.get("cover") or {}
    issuer = re.sub(r"<br\s*/?>", ", ", str(cover.get("issuerHtml") or "")).strip(", ")
    sections = []
    for sl in outline["slots"]:
        sections.append({
            "cite": sl["cite"], "part": sl["part"], "title": sl["title"],
            "kind": sl.get("kind") or "section", "brief": sl.get("brief") or "",
            "status": "reserved", "body": [],
        })
    return {
        "meta": {
            "title": entry["title"], "short": entry.get("short") or "",
            "subtitle": cover.get("subtitle") or "", "issuer": issuer,
            "edition": "Working compilation. Slots in book order.",
            "pageHtml": f"codex.html?book={entry['id']}",
            "sectionCount": 0, "approxPages": 0, "crossRefTargets": 0,
        },
        "parts": [dict(p) for p in outline["parts"]],
        "sections": sections,
    }


# ---------------------------------------------------------------- main entry

def create_book(id: str, title: str, short: str | None = None, brief: str | None = None,
                sources: list[str] | None = None, blank: bool = False,
                base_url: str = DEFAULT_BASE_URL, model: str = "", timeout: int = 240,
                root: Path | None = None, books_path: Path | None = None, log=None) -> dict:
    """Draft (or template) and register a new book. Returns
    ``{"ok": True, "book": entry, "files": [repo-relative paths], "drafted": bool, "notes": [...]}``.
    Raises BookError for requests that must be refused.
    """
    root = Path(root or ROOT).resolve()
    books_path = Path(books_path or root / LAWS_REL / "books.json")
    say = log or (lambda *_a: None)
    notes: list[str] = []

    book_id = str(id or "").strip()
    title = _clean(title, 120)
    if not ID_RE.match(book_id) or len(book_id) > 48:
        raise BookError("id must be kebab-case: lowercase letters/digits separated by single hyphens")
    if not title:
        raise BookError("title is required")
    title = _no_gm(title)
    brief = _no_gm(_clean(brief, 1200)) if brief else None
    short = _clean(short, 24) if short else None
    reg = json.loads(books_path.read_text(encoding="utf-8"))
    if any(b.get("id") == book_id for b in reg.get("books") or []):
        raise BookError(f"book '{book_id}' already exists in books.json")
    paths = _paths(root, book_id)
    for key in ("data", "forms", "outline", "theme"):
        if (root / paths[key]).exists():
            raise BookError(f"{paths[key]} already exists; pick another id")
    src_paths: list[Path] = []
    for s in sources or []:
        p = (root / str(s)).resolve()
        if not p.is_relative_to(root):
            raise BookError(f"source {s!r} is outside the repo")
        if not p.is_file():
            raise BookError(f"source {s!r} is not a file")
        src_paths.append(p)

    entry = blank_entry(book_id, title, short, brief, root)
    palette = dict(DEFAULT_THEME)
    outline = blank_outline(title, brief)
    drafted = False

    if not blank:
        models = lm_available(base_url)
        mdl = model or (models[0] if models else "")
        if not mdl:
            notes.append("LM Studio not reachable; wrote the blank template")
        else:
            say(f"drafting {book_id} with {mdl}")
            ctx = _context(title, brief, src_paths, root)
            ask = f"BOOK: {title}\nSHORT: {entry['short']}\nWHAT IT COVERS: {brief or title}\n\n{ctx}"
            raw_entry = _chat_json(base_url, mdl, ENTRY_SYSTEM, ask, timeout, 2200)
            if raw_entry:
                entry = merge_entry(entry, raw_entry)
                palette = valid_palette(raw_entry.get("theme"))
                drafted = True
            else:
                notes.append("entry draft failed; cover/voice/theme are the template")
            raw_outline = _chat_json(base_url, mdl, OUTLINE_SYSTEM, ask, timeout, 4000)
            outline = valid_outline(raw_outline, title, brief) if raw_outline else outline
            if not raw_outline or outline == blank_outline(title, brief):
                notes.append("outline draft failed validation; used the template outline")
            else:
                drafted = True
    if src_paths:
        entry["generator"]["browse"] = [p.relative_to(root).as_posix() for p in src_paths]

    written = []

    def write(rel: str, text: str) -> None:
        p = root / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text, encoding="utf-8", newline="\n")
        written.append(rel)

    write(paths["theme"], theme_css(title, palette))
    write(paths["outline"], json.dumps(outline, indent=2, ensure_ascii=False) + "\n")
    write(paths["forms"], json.dumps({
        "meta": {"title": f"{title} — Forms Registry",
                 "note": f"Forms for codex.html?book={book_id}. Validated JSON from tools/gen-mages-forms.py --book {book_id}."},
        "forms": []}, indent=2, ensure_ascii=False) + "\n")
    append_entry(books_path, entry)
    written.append(books_path.relative_to(root).as_posix() if books_path.is_relative_to(root) else str(books_path))
    write(paths["data"], json.dumps(init_data(entry, outline), indent=2, ensure_ascii=False) + "\n")
    say(f"created {book_id}: {len(outline['slots'])} slots, {len(written)} files")
    return {"ok": True, "book": entry, "files": written, "drafted": drafted, "notes": notes}


if __name__ == "__main__":
    print("use: python tools/gen-rulebook.py --new-book <id> --title \"...\" [--blank]", file=sys.stderr)
    raise SystemExit(2)
