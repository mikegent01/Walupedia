#!/usr/bin/env python3
"""Generic rulebook generator: any book registered in Reputation-Matrix2/data/laws/books.json.

Thin wrapper over tools/gen-mages-guild-code.py (same water-level fill, same
flags). `--book` picks the registry entry; everything else is forwarded.

  python tools/gen-rulebook.py --book iron-legion --init
  python tools/gen-rulebook.py --book iron-legion --status
  python tools/gen-rulebook.py --book iron-legion --overnight --target 300
  python tools/gen-rulebook.py --book iron-legion --count 5

Create a new book (drafted by LM Studio, or a blank template with --blank /
when LM Studio is down), register it and reserve every slot:

  python tools/gen-rulebook.py --new-book harbour-code --title "Rogueport Harbour Code" \\
      --brief "dock dues, berths, smuggling penalties" --source Reputation-Matrix2/data/factions/iron-legion-data.js
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))


def load_generator():
    """Import gen-mages-guild-code.py (hyphenated filename) as a fresh module."""
    spec = importlib.util.spec_from_file_location("gen_mages_guild_code", HERE / "gen-mages-guild-code.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def new_book(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="gen-rulebook.py --new-book")
    ap.add_argument("--new-book", dest="id", required=True, help="kebab-case id, e.g. harbour-code")
    ap.add_argument("--title", required=True)
    ap.add_argument("--short", default=None, help="citation short form, e.g. R.H.C.")
    ap.add_argument("--brief", default=None, help="what the book covers (steers the draft)")
    ap.add_argument("--source", action="append", default=[], help="repo-relative file to read as context (repeatable)")
    ap.add_argument("--blank", action="store_true", help="skip LM Studio; write the blank template")
    ap.add_argument("--base-url", default="http://127.0.0.1:1234/v1")
    ap.add_argument("--model", default="")
    ap.add_argument("--timeout", type=int, default=240)
    a = ap.parse_args(argv)
    from rulebook_newbook import BookError, create_book
    try:
        res = create_book(id=a.id, title=a.title, short=a.short, brief=a.brief, sources=a.source,
                          blank=a.blank, base_url=a.base_url, model=a.model, timeout=a.timeout,
                          log=lambda m: print(m, file=sys.stderr))
    except BookError as e:
        print(f"refused: {e}", file=sys.stderr)
        return 2
    for n in res.get("notes") or []:
        print("note:", n, file=sys.stderr)
    print(json.dumps({"ok": True, "id": res["book"]["id"], "drafted": res["drafted"], "files": res["files"]}, indent=2))
    print(f"next: python tools/gen-rulebook.py --book {res['book']['id']} --overnight", file=sys.stderr)
    return 0


def main(argv: list[str] | None = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    if "--new-book" in argv:
        return new_book(argv)
    if "--book" not in argv and not any(x.startswith("--book=") for x in argv):
        print("gen-rulebook.py needs --book <id> (or --new-book <id>); see --help of gen-mages-guild-code.py for the rest", file=sys.stderr)
        if "-h" in argv or "--help" in argv:
            print(__doc__)
            return 0
        return 2
    return load_generator().main(argv)


if __name__ == "__main__":
    raise SystemExit(main())
