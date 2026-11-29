#!/usr/bin/env python3
"""Draft chatroom voice sheets for every character that has none yet.

Reads the characters bundle and `Reputation-Matrix2/data/voices.json`, asks the
model loaded in LM Studio for a sheet per missing character (register, sounds,
never, lines — the shape docs/CHATROOM_GUIDE.md → Voice sheets describes), and
appends each one to voices.json as soon as it validates, so an interrupted run
keeps what it made and a rerun picks up where it stopped. Existing sheets are
never touched, and the file keeps its exact layout (CRLF, blank line between
sheets).

    python3 tools/draft-voice-sheets.py                 # every missing character
    python3 tools/draft-voice-sheets.py --limit 3       # try a few first
    python3 tools/draft-voice-sheets.py --only mona,kat --dry-run
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "Reputation-Matrix2" / "tools"))
from genkit.client import ContextExceededError, LMStudioClient, LMStudioError  # noqa: E402

CHARACTERS = ROOT / "Reputation-Matrix2" / "data" / "characters.json"
VOICES = ROOT / "Reputation-Matrix2" / "data" / "voices.json"
ENDPOINT = "http://localhost:1234/v1/chat/completions"
SKIP = {"mike"}  # rule zero: the GM's record is a historical artifact
EXAMPLE_ID = "luigi"
BANNED = re.compile(r"\bmike\b|\bGM\b|\bplayer\b|\bDiscord\b", re.IGNORECASE)

SYSTEM = (
    "You write voice sheets for an in-world roleplay chatroom about a tabletop "
    "campaign set in a dark, comic Mushroom-Kingdom-style world. A voice sheet "
    "tells an actor how a character SOUNDS: their register, verbal tics and "
    "vocabulary, what they would never do or say, and sample lines in their own "
    "mouth. Write in British spelling. Stay in-world: never mention games, "
    "players, dice, a GM or real people. Answer with one JSON object only."
)


def load_voices() -> tuple[str, dict]:
    raw = VOICES.read_bytes().decode("utf-8")
    return raw, json.loads(raw)


def serialise(sheets: dict) -> str:
    parts = [json.dumps({k: v}, indent=2, ensure_ascii=False)[2:-2] for k, v in sheets.items()]
    return ("{\n" + ",\n\n".join(parts) + "\n}\n").replace("\n", "\r\n")


def clean(text: str, cap: int) -> str:
    text = re.sub(r"<[^>]+>", " ", str(text or ""))
    text = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", text)
    text = re.sub(r"[#*_>`]+", "", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text[:cap] + ("…" if len(text) > cap else "")


def dossier(rec: dict, cap: int) -> str:
    rows = [f"Name: {rec.get('name') or rec['id']}"]
    for key in ("title", "race", "status", "affiliation"):
        if rec.get(key):
            value = rec[key]
            if isinstance(value, list):
                value = ", ".join(map(str, value))
            rows.append(f"{key.capitalize()}: {clean(value, 200)}")
    if rec.get("summary"):
        rows.append(f"Summary: {clean(rec['summary'], 600)}")
    if rec.get("description"):
        rows.append(
            "Archive entry (written by Waluigi, the biased archivist — use it for "
            f"facts, NOT for this character's tone): {clean(rec['description'], cap)}"
        )
    return "\n".join(rows)


def prompt(rec: dict, example: dict, cap: int) -> str:
    name = rec.get("name") or rec["id"]
    return (
        f"Here is a finished voice sheet for Luigi, as a model of quality and shape:\n"
        f"{json.dumps(example, ensure_ascii=False)}\n\n"
        f"Now write the voice sheet for this character:\n{dossier(rec, cap)}\n\n"
        f"Rules:\n"
        f"- register: 3 to 5 sentences on how {name} talks (person, pace, attitude, what they reach for). At least 120 characters.\n"
        f"- sounds: 4 to 6 short strings — catchphrases, tics, vocabulary, recurring topics, quoted where possible.\n"
        f"- never: 2 to 4 short strings — what would break the character.\n"
        f"- lines: 5 sample lines of dialogue spoken by {name} in first person, no stage directions, no asterisks, grounded in the dossier.\n"
        f"- Base it on the dossier; where it is silent, choose a voice that fits their race, role and faction. Do not invent new plot facts.\n\n"
        'Return exactly: {"register": "...", "sounds": ["..."], "never": ["..."], "lines": ["..."]}'
    )


def validate(sheet: dict) -> dict:
    out = {}
    reg = sheet.get("register")
    if not isinstance(reg, str) or len(reg.strip()) < 100:
        raise ValueError("register missing or too short")
    out["register"] = reg.strip()
    for key, lo, hi in (("sounds", 3, 6), ("never", 2, 4), ("lines", 4, 6)):
        items = [s.replace("\"'", "'").replace("'\"", "'").strip().strip('*').strip()
                 for s in sheet.get(key) or [] if isinstance(s, str) and s.strip()]
        if len(items) < lo:
            raise ValueError(f"{key}: need at least {lo}, got {len(items)}")
        out[key] = items[:hi]
    blob = json.dumps(out, ensure_ascii=False)
    if BANNED.search(blob):
        raise ValueError("out-of-world word in sheet")
    return out


def draft(client: LMStudioClient, rec: dict, example: dict) -> dict:
    last: Exception | None = None
    for cap in (1800, 1800, 900, 400):
        try:
            raw = client.complete_json(SYSTEM, prompt(rec, example, cap), temperature=0.8, max_tokens=3000)
            return validate(raw)
        except ContextExceededError as error:
            last = error
            continue
        except (LMStudioError, ValueError) as error:
            last = error
            continue
    raise RuntimeError(str(last))


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", default="", help="LM Studio model id (default: first loaded)")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--only", default="", help="comma-separated character ids")
    ap.add_argument("--dry-run", action="store_true", help="print sheets, do not write")
    args = ap.parse_args()

    raw, voices = load_voices()
    if serialise(voices) != raw:
        print("voices.json layout is not the one this tool writes; refusing to rewrite it.", file=sys.stderr)
        return 2
    chars = json.loads(CHARACTERS.read_text(encoding="utf-8"))
    only = {s.strip() for s in args.only.split(",") if s.strip()}
    todo = [c for c in chars if c.get("id") and c["id"] not in voices and c["id"] not in SKIP
            and (not only or c["id"] in only)]
    if args.limit:
        todo = todo[: args.limit]

    client = LMStudioClient(ENDPOINT, model=args.model, timeout=600)
    print(f"model: {args.model or client.ping()} | missing: {len(todo)}", flush=True)
    example = voices[EXAMPLE_ID]
    done = failed = 0
    for i, rec in enumerate(todo, 1):
        t0 = time.time()
        try:
            sheet = draft(client, rec, example)
        except RuntimeError as error:
            failed += 1
            print(f"[{i}/{len(todo)}] FAIL {rec['id']}: {error}", flush=True)
            continue
        if args.dry_run:
            print(json.dumps({rec["id"]: sheet}, indent=2, ensure_ascii=False))
        else:
            voices[rec["id"]] = sheet
            VOICES.write_bytes(serialise(voices).encode("utf-8"))
        done += 1
        print(f"[{i}/{len(todo)}] ok {rec['id']} ({time.time() - t0:.0f}s)", flush=True)
    print(f"done: {done} written, {failed} failed", flush=True)
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
