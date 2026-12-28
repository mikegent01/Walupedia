"""Keep the Foundry world tile showing the newest filing's lead image.

The workflow server runs `watch()` in a thread. It copies the image of the
newest-dated event over one fixed file in Foundry's Data folder and points the
world's `background` at that file. The file name never changes, so after the
first time a new filing needs no Foundry restart, only a page refresh.

    python workflow/world_cover.py            # one pass
    python workflow/world_cover.py --dry-run  # say what a pass would do

WALUIPEDIA_COVER_WORLD   world folder to update (default midlands; "off" disables)
WALUIPEDIA_FOUNDRY_DATA  Foundry's Data folder (found automatically otherwise)
"""
from __future__ import annotations

import importlib.util
import json
import os
import re
import sys
import time
import urllib.request
from pathlib import Path
from typing import Any, Callable

ROOT = Path(__file__).resolve().parents[1]
RM_ROOT = ROOT / "Reputation-Matrix2"
COVER = "bg/waluipedia-latest-filing.jpg"   # browsers sniff the real type, so a PNG source is fine
MONTHS = ["firstlight", "chillwind", "veridia", "bloom", "floria", "efferd",
          "highsun", "harvestide", "aethel", "darkmoon", "frostfall", "deepwinter"]
_CODE = re.compile(r"^TC:(\d{3,4})-(\d{2})-(\d{2})")
_DAY_FIRST = re.compile(r"(\d{1,2})(?:st|nd|rd|th)?\s+(%s),?\s+(\d{3,4})\s*BF" % "|".join(MONTHS), re.I)
_MONTH_FIRST = re.compile(r"(%s)\s+(\d{1,2}),?\s+(\d{3,4})\s*BF" % "|".join(MONTHS), re.I)


def event_day(event: dict[str, Any]) -> tuple[int, int, int] | None:
    """(year, month, day) from the time code, else from the written date."""
    m = _CODE.match(str(event.get("timeCode") or ""))
    if m:
        return int(m[1]), int(m[2]), int(m[3])
    text = str(event.get("date") or "")
    m = _DAY_FIRST.search(text)
    if m:
        return int(m[3]), MONTHS.index(m[2].lower()) + 1, int(m[1])
    m = _MONTH_FIRST.search(text)
    if m:
        return int(m[3]), MONTHS.index(m[1].lower()) + 1, int(m[2])
    return None


def latest_filing(events: list[dict[str, Any]], today: tuple[int, int, int],
                  asset_root: Path = RM_ROOT) -> tuple[dict[str, Any], Path] | None:
    """Newest in-world day up to the campaign's current date, among events whose
    image exists. Hours are often unrecorded, so on a shared day the later
    filing wins."""
    best = None
    for order, event in enumerate(events):
        day, image = event_day(event), event.get("image")
        if not day or day > today or not isinstance(image, str) or not image:
            continue
        path = asset_root / image
        if path.is_file() and (best is None or (day, order) > best[0]):
            best = ((day, order), event, path)
    return (best[1], best[2]) if best else None


def find_foundry_data() -> Path | None:
    """The sheet suite already knows where Foundry lives; ask it."""
    spec = importlib.util.spec_from_file_location("waluipedia_sheets_suite", ROOT / "tools" / "sheets-suite.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    path, _how = module.find_foundry_data()
    return Path(path) if path else None


def world_is_open(foundry_data: Path) -> bool:
    """Whether Foundry has a world launched; it owns world.json while it does."""
    try:
        options = json.loads((foundry_data.parent / "Config" / "options.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        options = {}
    prefix = str(options.get("routePrefix") or "").strip("/")
    url = "http://127.0.0.1:%s/%sapi/status" % (options.get("port") or 30000, prefix + "/" if prefix else "")
    try:
        with urllib.request.urlopen(url, timeout=2) as response:
            return bool(json.load(response).get("active"))
    except (OSError, ValueError):
        return False


def _replace(path: Path, data: bytes) -> None:
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_bytes(data)
    os.replace(tmp, path)


def sync(foundry_data: Path, world: str, *, rm_root: Path = RM_ROOT, write: bool = True,
         is_open: Callable[[Path], bool] = world_is_open) -> list[str]:
    """One pass. Returns a line per change made (or, without `write`, due)."""
    manifest = foundry_data / "worlds" / world / "world.json"
    if not manifest.is_file():
        raise FileNotFoundError(f"no Foundry world at {manifest}")
    data = json.loads((rm_root / "data" / "events.json").read_text(encoding="utf-8"))
    events = list(data.values()) if isinstance(data, dict) else data
    now = json.loads((rm_root / "data" / "currentDate.json").read_text(encoding="utf-8"))
    found = latest_filing(events, (now["year"], now["monthIndex"] + 1, now["day"]), rm_root)
    if not found:
        return []
    event, source = found
    done = []

    target = foundry_data / COVER
    image = source.read_bytes()
    if not target.is_file() or target.read_bytes() != image:
        if write:
            target.parent.mkdir(exist_ok=True)
            _replace(target, image)
        done.append(f"tile image is now {event.get('id')} ({source.name})")

    record = json.loads(manifest.read_text(encoding="utf-8"))
    if record.get("background") != COVER and not is_open(foundry_data):
        previous = record.get("background")
        record["background"] = COVER
        if write:
            _replace(manifest, json.dumps(record, indent=2, ensure_ascii=False).encode("utf-8"))
        done.append(f"{world} background was {previous}, now {COVER} (restart Foundry once to see it)")
    return done


def watch(say: Callable[[str], None] = print, interval: float = 30.0) -> None:
    world = os.environ.get("WALUIPEDIA_COVER_WORLD", "midlands").strip()
    if world.lower() in ("", "off", "0", "none"):
        return
    last_error = ""
    try:
        foundry_data = find_foundry_data()
    except Exception as exc:  # the cover is a nicety; never take the server down
        say(f"World tile: {exc}")
        return
    if foundry_data is None or not (foundry_data / "worlds" / world).is_dir():
        say(f"World tile: no Foundry world '{world}' on this machine, not updating it.")
        return
    while True:
        try:
            for line in sync(foundry_data, world):
                say(f"World tile: {line}")
            last_error = ""
        except Exception as exc:  # a half-written bundle or locked file: retry next pass
            if str(exc) != last_error:
                last_error = str(exc)
                say(f"World tile: {exc}")
        time.sleep(interval)


if __name__ == "__main__":
    folder = find_foundry_data()
    if folder is None:
        raise SystemExit("Foundry's Data folder was not found; set WALUIPEDIA_FOUNDRY_DATA")
    dry = "--dry-run" in sys.argv
    lines = sync(folder, os.environ.get("WALUIPEDIA_COVER_WORLD", "midlands").strip(), write=not dry)
    print("\n".join(("would do: " if dry else "") + line for line in lines) or "nothing to change")
