"""The chatroom inbox: character cards and chats waiting to be imported.

tools/cai-export-extension posts here; the chatroom page reads what is pending,
imports it, and acknowledges each item, which deletes it. Nothing in here
touches the chatroom's own save or the encyclopedia's stores.

    GET  /api/inbox            what is pending, oldest first
    GET  /api/inbox?id=<id>    one item, with its data
    POST /api/inbox            {kind: "card"|"chat", name, data} -> {id}
    POST /api/inbox-ack        {id} -> clears it

server.py binds every interface and answers any origin, so these routes carry
their own guard: this machine only, and only the extension or a local page.
"""
from __future__ import annotations

import ipaddress
import json
import os
import re
import time
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

INBOX_DIR = Path(os.environ.get("WORKFLOW_INBOX_DIR") or Path(__file__).resolve().parent / "inbox")
ROUTES = ("/api/inbox", "/api/inbox-ack")
MAX_BYTES = 16 * 1024 * 1024
MAX_PENDING = 100
# Fixed by the "key" in tools/cai-export-extension/manifest.json.
EXTENSION_ORIGIN = "chrome-extension://gaoaohdapffpihledjcoinkdnnhiekic"
LOCAL_HOSTS = ("127.0.0.1", "localhost", "::1")
_ID = re.compile(r"\d{20}-(?:card|chat)-[0-9a-f]{8}")


def _is_local(host: str | None) -> bool:
    return (host or "").lower() in LOCAL_HOSTS


def allowed_origin(origin: str | None) -> bool:
    """The extension, or a chatroom page served from this machine (the site
    port is configurable, so any port will do)."""
    if not origin:
        return False
    if origin == EXTENSION_ORIGIN:
        return True
    try:
        parsed = urlparse(origin)
        return parsed.scheme == "http" and _is_local(parsed.hostname)
    except ValueError:
        return False


def refusal(client_ip: str, host: str | None, origin: str | None, method: str) -> str:
    """Why this request may not use the inbox, or "" when it may."""
    try:
        ip = ipaddress.ip_address(client_ip.split("%")[0])
        ip = getattr(ip, "ipv4_mapped", None) or ip
        loopback = ip.is_loopback
    except ValueError:
        loopback = False
    if not loopback:
        return "the inbox only answers this computer"
    # A page on a hostname re-pointed at 127.0.0.1 is same-origin to itself
    # and sends no Origin, but it cannot hide the Host it asked for.
    try:
        host_ok = _is_local(urlparse("//" + (host or "")).hostname)
    except ValueError:
        host_ok = False
    if not host_ok:
        return "the inbox only answers on a local address"
    # A same-origin GET carries no Origin header; every browser POST does.
    if (origin or method == "POST") and not allowed_origin(origin):
        return "that origin may not use the inbox"
    return ""


def _path(item_id: Any) -> Path:
    value = str(item_id or "")
    if not _ID.fullmatch(value):
        raise ValueError("no such item")
    return INBOX_DIR / f"{value}.json"


def _pending() -> list[Path]:
    if not INBOX_DIR.is_dir():
        return []
    return sorted(p for p in INBOX_DIR.glob("*.json") if _ID.fullmatch(p.stem))


def store(payload: dict[str, Any]) -> dict[str, Any]:
    kind, data = payload.get("kind"), payload.get("data")
    if kind == "card":
        inner = data.get("data") if isinstance(data, dict) else None
        if not isinstance(inner, dict) or data.get("spec") != "chara_card_v2" \
                or not str(inner.get("name") or "").strip():
            raise ValueError("that is not a chara_card_v2 card with a name")
    elif kind == "chat":
        rows = data.get("messages") if isinstance(data, dict) else None
        if not isinstance(rows, list) or not rows or not all(
                isinstance(r, dict) and isinstance(r.get("mes"), str) for r in rows):
            raise ValueError("that is not a chat with messages")
    else:
        raise ValueError("kind must be card or chat")
    if len(_pending()) >= MAX_PENDING:
        raise ValueError("the inbox is full; open the chatroom to import what is waiting")
    name = re.sub(r"\s+", " ", str(payload.get("name") or "")).strip()[:120]
    item_id = f"{time.time_ns():020d}-{kind}-{os.urandom(4).hex()}"
    INBOX_DIR.mkdir(parents=True, exist_ok=True)
    path = _path(item_id)
    # Written aside and renamed, so a reader never sees half an item.
    partial = path.with_suffix(".part")
    partial.write_text(json.dumps({"id": item_id, "kind": kind, "name": name, "data": data},
                                  ensure_ascii=False), encoding="utf-8")
    partial.replace(path)
    return {"id": item_id}


def listing() -> dict[str, Any]:
    return {"items": [{"id": p.stem, "kind": p.stem.split("-")[1]} for p in _pending()]}


def load(item_id: str) -> dict[str, Any]:
    path = _path(item_id)
    if not path.is_file():
        raise ValueError("no such item")
    return json.loads(path.read_text(encoding="utf-8"))


def acknowledge(payload: dict[str, Any]) -> dict[str, Any]:
    path = _path(payload.get("id"))
    path.unlink(missing_ok=True)      # two tabs may both say so; that is fine
    return {"cleared": path.stem}
