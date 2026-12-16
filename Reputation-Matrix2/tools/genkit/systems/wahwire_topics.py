"""WAHwire news topics and rich post formats.

The author pass gives every event one plain post. A real feed is more than a
column of one-liners: stories trend, desks run polls, somebody posts a thread,
somebody tallies the damage, somebody quote-posts the take they hate. The
renderer in index.html already draws polls, threads, ledgers and quote-posts;
nothing generated them. These two systems do.

  wahwire-topics   (stage 1) — the news desk. Reads a window of consecutive
                   events (newest first) and groups them into 1-3 news topics:
                   a headline, a blurb, one tag, a category and the events it
                   covers. A topic may *continue* an existing one, which is how
                   a story keeps trending across sessions.
                   Writes data/wahwire/topics.json.

  wahwire-formats  (stage 1) — for each topic, posts in the formats the feed
                   is short of: poll, thread, ledger, quote. Every post is
                   tied to its topic (`topic`), carries the topic tag, links
                   the topic's events, and is gated on a verbatim evidence
                   quote from those events like the author pass.
                   Writes data/wahwire/posts.json.

Format posts carry the wahwire-v2 quality mark so the discuss pass threads
them, but they do not count as "covering" an event for the author pass (see
wahwire._uncovered_records): a poll about a story is not that story's post.
"""

from __future__ import annotations

import json
import re
import threading
from typing import Any

from ..settings import ROOT
from ..spec import SystemSpec, Task, TaskResult, ValidationError, provenance
from ..storage import atomic_write_json, read_json
from . import wahwire as ww

TOPICS_FILE = ROOT / "data" / "wahwire" / "topics.json"
EVENTS_FILE = ROOT / "data" / "events.json"

WINDOW = 5            # events shown to the news desk per task
FORMAT_TARGET = 2     # rich-format posts wanted per topic
FORMATS = ("poll", "thread", "ledger", "quote")
CATEGORIES = ("war", "politics", "crime", "arcana", "economy", "society",
              "expedition", "disaster")

_TOPIC_LOCK = threading.Lock()


# --------------------------------------------------------------------------
# shared helpers
# --------------------------------------------------------------------------

def _topics_doc() -> dict[str, Any]:
    doc = read_json(TOPICS_FILE, default=None)
    if not isinstance(doc, dict):
        doc = {}
    doc.setdefault("version", 1)
    doc.setdefault("topics", [])
    doc.setdefault("considered", [])
    return doc


def topics() -> list[dict[str, Any]]:
    return [t for t in _topics_doc()["topics"] if isinstance(t, dict) and t.get("id")]


def _events() -> list[dict[str, Any]]:
    data = read_json(EVENTS_FILE, default=[])
    return [r for r in data if isinstance(r, dict) and r.get("id")] if isinstance(data, list) else []


def _events_by_id() -> dict[str, dict[str, Any]]:
    return {r["id"]: r for r in _events()}


def _slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", text.casefold()).strip("_")[:48]


def _event_view(record: dict[str, Any], cap: int = 700) -> dict[str, Any]:
    keep = ("id", "name", "date", "type", "location", "summary", "outcome", "aftermath")
    return {
        k: (v[:cap] + " […]" if isinstance(v, str) and len(v) > cap else v)
        for k, v in record.items() if k in keep and v not in (None, "", [], {})
    }


def _corpus(records: list[dict[str, Any]]) -> str:
    return " ".join(ww._record_corpus(r) + " " + ww._evidence_text(r.get("outcome", ""))
                    for r in records)


def _check_evidence(quote: str, records: list[dict[str, Any]]) -> str:
    quote = " ".join(str(quote or "").split()).strip('"“”')
    normal = ww._evidence_text(quote)
    if not 4 <= len(normal.split()) <= 18:
        raise ValidationError("evidenceQuote must be an exact 4-18 word excerpt from the supplied events")
    if normal not in _corpus(records):
        raise ValidationError("evidenceQuote is not verbatim in the supplied events")
    return quote


def _check_prose(text: str, field: str, lo: int, hi: int) -> str:
    if not isinstance(text, str):
        raise ValidationError(f"{field} missing")
    text = " ".join(text.split())
    if not lo <= len(text) <= hi:
        raise ValidationError(f"{field} is {len(text)} characters; keep it between {lo} and {hi}")
    if "#" in text:
        raise ValidationError(f"no hashtags in {field}; tags go in the tag field only")
    if re.search(r"[\U0001F000-\U0001FAFF]", text):
        raise ValidationError(f"no emoji in {field}")
    return text


# --------------------------------------------------------------------------
# wahwire-topics — the news desk
# --------------------------------------------------------------------------

TOPIC_SYSTEM = """You are the news desk of WAHwire, an in-world social feed inside a tabletop
campaign archive. You are given a few consecutive historical records. Group them into
the news TOPICS the feed would be talking about: the stories people would follow,
argue over and tag.

Return strictly valid JSON only, no commentary, no code fence:

{
  "topics": [
    {
      "continues": "<id of an EXISTING topic this extends, or empty string>",
      "title": "<headline, 3-10 words, in-world, no clickbait question marks>",
      "blurb": "<1-2 sentences: what the story is and why the feed cares>",
      "tag": "<one lowercase word, no #, the tag people would use>",
      "category": "<one of the listed categories>",
      "eventIds": ["<ids from the supplied records only>"],
      "evidenceQuote": "<exact 4-18 word excerpt from one of those records>"
    }
  ]
}

Rules:
- 1 to 3 topics. Each record belongs to at most one topic. A record nobody would
  talk about can be left out.
- If a record is clearly the next chapter of an existing topic, set `continues` to
  that topic's id and reuse its tag. Otherwise leave `continues` empty.
- Stay inside what the records say. No new deaths, victories, dates or names.
- Headlines are short and concrete. Do not repeat a record's title verbatim.
"""


def _considered() -> set[str]:
    doc = _topics_doc()
    seen = set(doc.get("considered") or [])
    for t in doc["topics"]:
        seen.update(t.get("eventIds") or [])
    return seen


def _topic_windows(count: int) -> list[list[dict[str, Any]]]:
    seen = _considered()
    fresh = [r for r in reversed(_events()) if r["id"] not in seen]   # newest first
    return [fresh[i:i + WINDOW] for i in range(0, len(fresh), WINDOW)][:count]


def _topic_tasks(count: int) -> list[Task]:
    out = []
    for window in _topic_windows(count):
        ids = [r["id"] for r in window]
        out.append(Task(
            system_id="wahwire-topics", key=f"topics:{ids[0]}",
            label=f"wahwire topics · {window[0].get('name') or ids[0]} (+{len(ids) - 1})",
            payload={"eventIds": ids}, phase="topics",
        ))
    return out


def _topic_pending() -> int:
    seen = _considered()
    left = sum(1 for r in _events() if r["id"] not in seen)
    return (left + WINDOW - 1) // WINDOW


def _topic_prompt(task: Task) -> tuple[str, str]:
    by_id = _events_by_id()
    records = [by_id[i] for i in task.payload["eventIds"] if i in by_id]
    existing = [
        {"id": t["id"], "title": t.get("title"), "tag": t.get("tag")}
        for t in topics()[-25:]
    ]
    prompt = (
        "RECORDS (newest first):\n"
        + json.dumps([_event_view(r) for r in records], ensure_ascii=False, indent=2)
        + "\n\nEXISTING TOPICS (continue one only if a record is clearly its next chapter):\n"
        + (json.dumps(existing, ensure_ascii=False, indent=2) if existing else "  (none yet)")
        + f"\n\nCATEGORIES: {', '.join(CATEGORIES)}\n\nGroup these records into topics."
    )
    return TOPIC_SYSTEM, prompt


def _topic_validate(task: Task, raw: dict[str, Any]) -> dict[str, Any]:
    window = task.payload["eventIds"]
    by_id = _events_by_id()
    existing = {t["id"]: t for t in topics()}
    items = raw.get("topics")
    if not isinstance(items, list) or not 1 <= len(items) <= 3:
        raise ValidationError("return 1 to 3 topics in a `topics` list")
    used: set[str] = set()
    clean = []
    for item in items:
        if not isinstance(item, dict):
            raise ValidationError("each topic must be an object")
        ids = [str(i) for i in (item.get("eventIds") or []) if str(i) in window]
        if not ids:
            raise ValidationError(f"a topic must list eventIds from: {', '.join(window)}")
        if used & set(ids):
            raise ValidationError("a record may belong to only one topic")
        used.update(ids)
        cont = str(item.get("continues") or "").strip()
        if cont and cont not in existing:
            raise ValidationError(f"`continues` names no existing topic: {cont!r}")
        tag = str(item.get("tag") or "").strip().lstrip("#").lower()
        if cont:
            tag = existing[cont].get("tag") or tag
        if not re.fullmatch(r"[a-z][a-z0-9]{1,19}", tag):
            raise ValidationError(f"tag must be one lowercase word, 2-20 letters (got {tag!r})")
        category = str(item.get("category") or "").strip().lower()
        if category not in CATEGORIES:
            raise ValidationError(f"category must be one of: {', '.join(CATEGORIES)}")
        title = _check_prose(item.get("title"), "title", 8, 80)
        if any(title.casefold() == str(by_id[i].get(k, "")).casefold()
               for i in ids for k in ("name", "title")):
            raise ValidationError("the headline repeats a record title; write a headline")
        blurb = _check_prose(item.get("blurb"), "blurb", 30, 260)
        quote = _check_evidence(item.get("evidenceQuote"), [by_id[i] for i in ids])
        clean.append({"continues": cont, "title": title, "blurb": blurb, "tag": tag,
                      "category": category, "eventIds": ids, "evidenceQuote": quote})
    return {"topics": clean}


def _topic_apply(task: Task, data: dict[str, Any]) -> TaskResult:
    model = task.payload.get("model", "")
    with _TOPIC_LOCK:
        doc = _topics_doc()
        by_id = {t["id"]: t for t in doc["topics"] if isinstance(t, dict)}
        made, extended = [], []
        for item in data["topics"]:
            if item["continues"] and item["continues"] in by_id:
                topic = by_id[item["continues"]]
                topic["eventIds"] = list(dict.fromkeys((topic.get("eventIds") or []) + item["eventIds"]))
                # The newest chapter's headline leads; the old one stays as history.
                topic.setdefault("history", []).append(topic.get("title"))
                topic["title"], topic["blurb"] = item["title"], item["blurb"]
                extended.append(topic["id"])
                continue
            tid = "topic_" + _slug(item["title"])
            while tid in by_id:
                tid += "_2"
            topic = {"id": tid, **{k: v for k, v in item.items() if k != "continues"}}
            topic.update(provenance("wahwire-topics", model))
            doc["topics"].append(topic)
            by_id[tid] = topic
            made.append(tid)
        doc["considered"] = sorted(set(doc["considered"]) | set(task.payload["eventIds"]))
        atomic_write_json(TOPICS_FILE, doc)
    return TaskResult(
        task=task, ok=True,
        detail=f"{len(made)} new topic(s), {len(extended)} continued",
        record=data, changed_paths=[str(TOPICS_FILE.relative_to(ROOT))],
    )


TOPICS_SPEC = SystemSpec(
    id="wahwire-topics",
    title="WAHwire · news topics",
    summary="Group events into trending news topics (headline, blurb, tag) in topics.json.",
    stage=1,
    next_tasks=_topic_tasks,
    build_prompt=_topic_prompt,
    validate=_topic_validate,
    apply=_topic_apply,
    pending=_topic_pending,
)


# --------------------------------------------------------------------------
# wahwire-formats — polls, threads, ledgers, quote-posts per topic
# --------------------------------------------------------------------------

FORMAT_SYSTEM = """You write one post for WAHwire, an in-world social feed inside a tabletop
campaign archive. The post is about a NEWS TOPIC the feed is following, and it must be
in the FORMAT you are given.

Return strictly valid JSON only, no commentary, no code fence. Always include:
  "author": "<one id from the author list>",
  "content": "<the post's own line, 1-2 short sentences, first person, in character>",
  "evidenceQuote": "<exact 4-18 word excerpt from one of the supplied records>",
  "likes": <integer 0-9000>,
  "tags": ["<0-2 extra lowercase single-word tags>"],
  "reaction": "<one of the listed reaction ids>"
plus the fields for the format:

  poll:   "poll": {"question": "<the question>", "options": [{"label": "<option>",
          "votes": <integer>}, ... 2-4 options], "closes": "<short in-world note>"}
          Options are opinions or predictions people would split on. Votes show how
          the public splits; an unpopular truth gets few votes.
  thread: "thread": ["<part 1>", "<part 2>", ... 3-5 parts]
          Each part is one short post continuing the last. It builds an argument
          or a timeline; it does not summarise the record line by line.
  ledger: "ledger": [{"label": "<item>", "value": "<tally>"}, ... 3-6 rows]
          A running tally the author keeps: losses, debts, promises, sightings.
          Any number in a value must appear in the records. Words are fine
          ("unpaid", "still missing", "twice").
  quote:  only the common fields. `content` answers the QUOTED POST shown below:
          agree, mock, correct or escalate it, in your own voice.

Rules:
- Stay inside what the records say. No new deaths, victories, dates or names.
- No hashtags and no emoji anywhere in the text.
- Never invent relatives, eyewitness status or private conversations.
"""


def _format_posts() -> dict[str, list[dict[str, Any]]]:
    """Format posts already filed, by topic id."""
    out: dict[str, list[dict[str, Any]]] = {}
    for post in ww._posts():
        if post.get("topic"):
            out.setdefault(str(post["topic"]), []).append(post)
    return out


def _feed_format_counts() -> dict[str, int]:
    counts = {f: 0 for f in FORMATS}
    for post in ww._posts():
        if post.get("type") in counts:
            counts[post["type"]] += 1
    return counts


def _quote_source(topic: dict[str, Any]) -> dict[str, Any] | None:
    """The most-liked live post about this topic's events, to quote-post."""
    ids = set(topic.get("eventIds") or [])
    pool = [
        p for p in ww._posts()
        if p.get("type", "text") == "text" and p.get("status") != "retired"
        and any(isinstance(l, dict) and l.get("id") in ids for l in p.get("links") or [])
    ]
    return max(pool, key=lambda p: int(p.get("likes") or 0), default=None)


def _format_tasks(count: int) -> list[Task]:
    done = _format_posts()
    feed = _feed_format_counts()
    out = []
    for topic in reversed(topics()):          # newest topics first
        have = {p.get("type") for p in done.get(topic["id"], [])}
        if len(have) >= FORMAT_TARGET:
            continue
        source = _quote_source(topic)
        options = [f for f in FORMATS if f not in have and (f != "quote" or source)]
        if not options:
            continue
        fmt = min(options, key=lambda f: feed[f])   # the format the feed is shortest of
        feed[fmt] += 1
        out.append(Task(
            system_id="wahwire-formats", key=f"format:{topic['id']}:{fmt}",
            label=f"wahwire {fmt} · {topic.get('title')}",
            payload={"topic": topic, "format": fmt,
                     "source": source if fmt == "quote" else None, "qualityV2": True},
            phase="formats",
        ))
        if len(out) >= count:
            break
    return out


def _format_pending() -> int:
    done = _format_posts()
    return sum(max(0, FORMAT_TARGET - len({p.get("type") for p in done.get(t["id"], [])}))
               for t in topics())


def _allowed_authors(task: Task, records: list[dict[str, Any]]) -> list[str]:
    present = {
        str(p.get("id")) for r in records for p in (r.get("participants") or [])
        if isinstance(p, dict) and p.get("id")
    }
    allowed = [a for a in ww.KNOWN_AUTHORS if a in present]
    # Polls and ledgers are desk work: the public desks may always run them.
    if task.payload["format"] in ("poll", "ledger") or not allowed:
        allowed += [a for a in ("wah_media_collective", "generic_toad") if a not in allowed]
    source = task.payload.get("source")
    if source:
        allowed = [a for a in allowed if a != source.get("author")] or ["generic_toad"]
    return allowed


def _format_prompt(task: Task) -> tuple[str, str]:
    topic, fmt = task.payload["topic"], task.payload["format"]
    by_id = _events_by_id()
    records = [by_id[i] for i in topic.get("eventIds") or [] if i in by_id][-4:]
    allowed = _allowed_authors(task, records)
    task.payload["allowedAuthors"] = allowed
    who = ww.voices()
    lines = []
    for a in allowed:
        v = who.get(a)
        note = (f"{v['name']} — {v['summary'][:300]}" if v else ww.ROLE_NOTES.get(a, ""))
        lines.append(f"  {a}" + (f" — {note}" if note else ""))
    barred = sorted(set(ww.recent_authors()) | set(ww.over_quota()))
    source = task.payload.get("source")
    prompt = (
        f"FORMAT: {fmt}\n\n"
        f"TOPIC: {topic.get('title')}  (tag: {topic.get('tag')}, {topic.get('category')})\n"
        f"{topic.get('blurb')}\n\n"
        "RECORDS:\n" + json.dumps([_event_view(r) for r in records], ensure_ascii=False, indent=2)
        + (f"\n\nQUOTED POST by @{source.get('author')}:\n\"{source.get('content')}\"" if source else "")
        + "\n\nAUTHORS — pick exactly one `author` id:\n" + "\n".join(lines)
        + (f"\nFORBIDDEN right now (posted too recently or too often): {', '.join(barred)}" if barred else "")
        + f"\n\nREACTION IDS: {', '.join(ww.SEED_REACTIONS)}\n\nWrite the {fmt} post."
    )
    return FORMAT_SYSTEM, prompt


def _numbers_ok(text: str, corpus: str) -> bool:
    return all(re.search(rf"(?<!\d){n}(?!\d)", corpus) for n in re.findall(r"\d+", text))


def _format_validate(task: Task, raw: dict[str, Any]) -> dict[str, Any]:
    topic, fmt = task.payload["topic"], task.payload["format"]
    by_id = _events_by_id()
    records = [by_id[i] for i in topic.get("eventIds") or [] if i in by_id]
    allowed = task.payload.get("allowedAuthors") or _allowed_authors(task, records)

    author = str(raw.get("author") or "").strip()
    if author not in allowed:
        raise ValidationError(f"author must be one of: {', '.join(allowed)}")
    if author in ww.recent_authors():
        raise ValidationError(f"{author} posted within the last {ww.AUTHOR_COOLDOWN} posts — pick a different account (cooldown)")
    if author in ww.over_quota():
        raise ValidationError(f"{author} already writes too much of the feed — pick another account")

    content = _check_prose(raw.get("content"), "content", 20, ww.POST_MAX_CHARS)
    ww._check_third_person(author, content)
    evidence = _check_evidence(raw.get("evidenceQuote"), records)
    reaction = str(raw.get("reaction") or "").strip().lower()
    if reaction not in ww.SEED_REACTIONS:
        raise ValidationError(f"reaction must be one of: {', '.join(ww.SEED_REACTIONS)}")
    try:
        likes = max(0, min(9000, int(raw.get("likes", 0))))
    except (TypeError, ValueError):
        likes = 0
    tags = [topic["tag"]]
    for t in raw.get("tags") or []:
        t = str(t).strip().lstrip("#").lower()
        if re.fullmatch(r"[a-z][a-z0-9]{1,19}", t) and t not in tags:
            tags.append(t)
    clean: dict[str, Any] = {"author": author, "content": content, "evidenceQuote": evidence,
                             "likes": likes, "tags": tags[:3], "reaction": reaction}
    corpus_raw = " ".join(json.dumps(_event_view(r, cap=4000), ensure_ascii=False) for r in records)
    text_for_similarity = content

    if fmt == "poll":
        poll = raw.get("poll") if isinstance(raw.get("poll"), dict) else {}
        question = _check_prose(poll.get("question"), "poll question", 10, 140)
        opts, labels = [], set()
        for o in poll.get("options") or []:
            if not isinstance(o, dict):
                continue
            label = _check_prose(o.get("label"), "poll option", 1, 70)
            if label.casefold() in labels:
                raise ValidationError("poll options must differ")
            labels.add(label.casefold())
            try:
                votes = max(0, min(20000, int(o.get("votes", 0))))
            except (TypeError, ValueError):
                votes = 0
            opts.append({"label": label, "votes": votes})
        if not 2 <= len(opts) <= 4:
            raise ValidationError("a poll needs 2 to 4 options")
        if not any(o["votes"] for o in opts):
            raise ValidationError("give the poll some votes")
        closes = " ".join(str(poll.get("closes") or "Poll closed").split())[:48]
        clean["poll"] = {"question": question, "options": opts, "closes": closes}
        text_for_similarity += " " + question
    elif fmt == "thread":
        parts = [_check_prose(s, "thread part", 20, ww.COMMENT_MAX_CHARS) for s in raw.get("thread") or []]
        if not 3 <= len(parts) <= 5:
            raise ValidationError("a thread needs 3 to 5 parts")
        for i, part in enumerate(parts):
            ww._check_third_person(author, part)
            twin = ww._too_similar(part, parts[:i], cutoff=0.7)
            if twin:
                raise ValidationError(f"thread parts repeat each other: \"{twin[:80]}\"")
        clean["thread"] = parts
        text_for_similarity += " " + " ".join(parts)
    elif fmt == "ledger":
        rows = []
        for r in raw.get("ledger") or []:
            if not isinstance(r, dict):
                continue
            label = _check_prose(r.get("label"), "ledger label", 2, 48)
            value = _check_prose(str(r.get("value", "")), "ledger value", 1, 60)
            if not _numbers_ok(label + " " + value, corpus_raw):
                raise ValidationError(f"ledger row \"{label}: {value}\" has a number the records do not state")
            rows.append({"label": label, "value": value})
        if not 3 <= len(rows) <= 6:
            raise ValidationError("a ledger needs 3 to 6 rows")
        clean["ledger"] = rows
    elif fmt == "quote":
        source = task.payload.get("source") or {}
        if not source.get("id"):
            raise ValidationError("no post to quote")
        clean["quoteOf"] = source["id"]

    existing = [str(p.get("content", "")) for p in ww._posts()[-60:]]
    twin = ww._too_similar(text_for_similarity if fmt != "thread" else content, existing, cutoff=0.66)
    if twin:
        raise ValidationError(f"this repeats a post already on the feed: \"{twin[:110]}\"")
    return clean


def _format_apply(task: Task, data: dict[str, Any]) -> TaskResult:
    topic, fmt = task.payload["topic"], task.payload["format"]
    post_id = f"ww_{fmt}_{topic['id']}"
    with ww._WRITE_LOCK:
        store = ww._load()
        posts = store.setdefault("posts", [])
        if any(p.get("id") == post_id for p in posts):
            return TaskResult(task=task, ok=False, detail="post already exists")
        window = {str(p.get("author")) for p in sorted(
            (p for p in posts if p.get("author")), key=lambda p: p.get("order") or 0
        )[-ww.AUTHOR_COOLDOWN:]}
        if data["author"] in window:
            return TaskResult(task=task, ok=False, retryable=True,
                              detail=f"{data['author']} is inside the cooldown",
                              reason=f"{data['author']} posted too recently (cooldown) — pick a different account")
        ww._claim_author(data["author"])
        by_id = _events_by_id()
        dated = [by_id[i] for i in topic.get("eventIds") or [] if i in by_id]
        order = max([p.get("order") or 0 for p in posts] or [0]) + 1
        entry = {
            "id": post_id, "author": data["author"], "type": fmt, "order": order,
            "date": None, "timestamp": (dated[-1].get("date") if dated else "") or "",
            "content": data["content"], "evidenceQuote": data["evidenceQuote"],
            "likes": data["likes"],
            "links": [{"id": i, "type": "event"} for i in topic.get("eventIds") or []],
            "tags": data["tags"], "topic": topic["id"], "reaction": data["reaction"],
            "comments": [],
        }
        for key in ("poll", "thread", "ledger", "quoteOf"):
            if key in data:
                entry[key] = data[key]
        entry.update(provenance("wahwire-formats", task.payload.get("model", "")))
        entry["_quality"] = {"validator": ww.QUALITY_MARK}
        posts.append(entry)
        atomic_write_json(ww.STORE, store)
    return TaskResult(
        task=task, ok=True, detail=f"{fmt} by {data['author']} on {topic['id']}",
        record=data, changed_paths=[str(ww.STORE.relative_to(ROOT))],
    )


FORMATS_SPEC = SystemSpec(
    id="wahwire-formats",
    title="WAHwire · polls, threads, ledgers, quotes",
    summary=f"Up to {FORMAT_TARGET} rich-format posts per news topic, evidence-gated.",
    # Stage 1, not 2: a stage-2 system would wait for every stage-1 system in
    # the archive to drain. With no topics yet it simply has no tasks.
    stage=1,
    next_tasks=_format_tasks,
    build_prompt=_format_prompt,
    validate=_format_validate,
    apply=_format_apply,
    repair=ww._author_repair,
    pending=_format_pending,
)

SPECS = [TOPICS_SPEC, FORMATS_SPEC]
