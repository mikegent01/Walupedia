#!/usr/bin/env python3
"""World tile sync, against a throwaway archive and Foundry folder.

    python tools/tests/test-world-cover.py
"""
import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "workflow"))
import world_cover as wc  # noqa: E402

FAILS = []


def check(name, cond):
    print(("PASS  " if cond else "FAIL  ") + name)
    if not cond:
        FAILS.append(name)


with tempfile.TemporaryDirectory() as tmp:
    rm, data = Path(tmp) / "rm", Path(tmp) / "Data"
    (rm / "data").mkdir(parents=True)
    world = data / "worlds" / "midlands"
    world.mkdir(parents=True)
    for name in "abcde":
        (rm / f"{name}.jpg").write_bytes(name.encode())
    events = [
        {"id": "future", "timeCode": "TC:1045-08-30/EBO", "image": "a.jpg"},
        {"id": "newest", "timeCode": "TC:1040-09-05T20:00/MAT", "image": "b.jpg"},
        {"id": "older-filed-later", "date": "4 Aethel, 1040 BF - after the retreat", "image": "c.jpg"},
        {"id": "undated", "date": "Undated", "image": "d.jpg"},
        {"id": "no-file", "timeCode": "TC:1040-09-05/MAT", "image": "missing.jpg"},
    ]

    def save():
        (rm / "data" / "events.json").write_text(json.dumps(events), encoding="utf-8")

    save()
    (rm / "data" / "currentDate.json").write_text('{"year":1040,"monthIndex":8,"day":5}')
    manifest = world / "world.json"
    manifest.write_text(json.dumps({"title": "Midlands", "playtime": 7, "background": "bg/tad.jpg"}))
    cover = data / wc.COVER

    def run(is_open, write=True):
        return wc.sync(data, "midlands", rm_root=rm, write=write, is_open=lambda _: is_open)

    check("dry run reports", len(run(False, write=False)) == 2)
    check("dry run writes nothing", not cover.exists() and "tad" in manifest.read_text())
    run(True)
    check("newest date wins, future/undated/missing skipped", cover.read_bytes() == b"b")
    check("world.json left alone while a world is open", "tad" in manifest.read_text())
    run(False)
    record = json.loads(manifest.read_text())
    check("world.json pointed at cover", record["background"] == wc.COVER)
    check("other world.json fields kept", record["title"] == "Midlands" and record["playtime"] == 7)
    check("second pass is a no-op", run(False) == [])
    events.append({"id": "same-day", "date": "Aethel 5, 1040 BF", "image": "e.jpg"})
    save()
    run(True)
    check("later filing on the same day replaces it", cover.read_bytes() == b"e")

sys.exit(1 if FAILS else 0)
