"""Prompt text for the Filing Desk, condensed from docs/STORY_FORMAT_GUIDE.md.

A local model never reads the guide; it gets the few rules that apply to the one
step it is doing. When the guide changes, change these to match.
"""
from __future__ import annotations

from desk_store import BANNED_WORDS

VOICE = ("You write for Waluipedia, an in-world encyclopedia of a tabletop campaign. The narrator is "
         "Waluigi: wry, theatrical, and exact about what the account does NOT establish. Write in-world. "
         "Never name players, Discord handles or the GM; say 'the Narrator' for the GM if needed. "
         "Do not invent facts.")

# STORY_FORMAT_GUIDE §4: part 350–450 words (second look <250 / >700), 10–14 parts per standard event.
PART_MIN, PART_TARGET, PART_MAX = 250, (350, 450), 700
PARTS_MIN, PARTS_MAX = 3, 14
WORDS_PER_PART_OF_ACCOUNT = 220   # roughly how much transcript one part covers

ASIDE_RULE = ("Near the end of the part, one Waluigi aside: its own paragraph, wrapped in single asterisks, "
              "opening '*WAH!' and 40-70 words long — a jab at what a character just did or gave away (greed, "
              "bluster, cowardice, a slip), a catch the party missed, or a tell pointing at a detail that "
              "pays off. He reacts to the people in the scene, never to the record itself (spelling, notes, "
              "players, the archive); he never previews.")
NO_ASIDE_RULE = "This part runs clean: no Waluigi aside at all."

PART_RULES = (
    "Rules for this part (STORY_FORMAT_GUIDE):\n"
    "- {lo}-{hi} words. Paragraphs of 30-40 words (3-6 sentences).\n"
    "- Shape: {opening}; action and quoted speech with bodies, objects and sounds, in the order the notes "
    "give them; the turn (the beat that costs someone something); {aside_slot}; one landing paragraph on "
    "the consequence, ending on a closing image that keeps the danger alive and, if LATER PARTS are "
    "listed, hints at what waits next without revealing it.\n"
    "- Close third person. Make it physical: show the beat, do not report it.\n"
    "- Every beat in YOUR NOTES appears, in order, and nothing from outside them. If the notes are thin, "
    "write a shorter part: never pad with description, never restate a beat, never repeat a sentence or "
    "image from earlier parts.\n"
    "- Texture (light, weather, sounds) may be added sparingly. Load-bearing facts may not: no new events, "
    "names, outcomes, owners or reasons that the notes do not give. Who does what stays exactly as in the "
    "notes.\n"
    "- The lines that carry a beat are quoted as spoken. Keep each speaker's voice: fix spelling so the "
    "reader follows, but keep their word choice, run-ons, stiffness and awkwardness — a pompous or "
    "fumbling speaker stays pompous or fumbling. Never polish one character into another's voice.\n"
    "- Events happen in exactly the order the notes give them (who acts, then what follows).\n"
    "- Turn the notes into a scene: describe what bodies, hands and eyes do between the lines. Never "
    "paste a sentence from the notes outside quotation marks.\n"
    "- Every spoken line is in quotation marks, and each new speaker starts a new paragraph.\n"
    "- Use the character names exactly as listed in the cast.\n"
    "- Never use these words outside a quote: " + ", ".join(BANNED_WORDS) + ".\n"
    "- Markdown only: no HTML, no tables, no heading (the heading is added for you)."
)
FIRST_OPENING = ("open on the situation in a short plain sentence or two, add ONE sensory detail of the place, "
                 "then give the first line that matters its own short paragraph (see the STYLE SAMPLE)")
STYLE_SAMPLE = ("STYLE SAMPLE (rhythm and layout only — never copy its words):\n"
                "One side of the manor had been secured. Only the other remained. Dust drifted through the "
                "stagnant air as Dan approached the next door.\n\nHe paused.\n\n"
                "\"I sense a summoned spirit in this room.\"\n")
LATER_OPENING = ("open on the situation or a line of speech, not on the air, dust, light or smell — the "
                 "setting is already established; one sensory detail later in the part is enough")


def part_length(slice_words: int) -> tuple[int, int]:
    """Words a part should run for the notes behind it: about 1.4x the notes, never padded past
    the guide's band. A thin slice makes a short part instead of filler."""
    hi = max(160, min(PART_TARGET[1], round(slice_words * 1.6)))
    lo = max(120, min(PART_TARGET[0], round(slice_words * 1.1)))
    return min(lo, hi - 40), hi


def part_prompt(i: int, n: int, part: dict, prev_tail: str, notes: str, aside: bool,
                later: str = "", hints: str = "", cast: str = "", length: tuple[int, int] | None = None) -> str:
    lines = "\n".join(f"- {l}" for l in part.get("lines") or []) or "- (none listed)"
    lo, hi = length or (380, PART_TARGET[1])
    rules = PART_RULES.format(lo=lo, hi=hi, opening=FIRST_OPENING if i == 1 else LATER_OPENING,
                              aside_slot=ASIDE_RULE if aside else NO_ASIDE_RULE)
    return (f"Write Part {i} of {n} of the archive article, titled \"{part.get('heading')}\".\n"
            f"In short: {part.get('beats')}\n"
            f"Lines to keep:\n{lines}\n"
            + (f"Cast (use these names): {cast}\n" if cast else "")
            + (f"The previous part ended: \"{prev_tail}\"\n" if prev_tail else "This is the opening part.\n")
            + (f"The filer's framing of the whole session (follow it): {hints}\n" if hints else "")
            + (f"LATER PARTS cover these beats — do NOT write them: {later}\n" if later
               else "This is the final part: land the session's ending.\n")
            + f"\n{rules}\n" + (f"\n{STYLE_SAMPLE}" if i == 1 else "")
            + f"\nYOUR NOTES (this part covers exactly these, start to finish):\n{notes}")


def expand_prompt(text: str, words: int, target: tuple[int, int] = PART_TARGET) -> str:
    return (f"This part of an archive article is only {words} words; the guide wants {target[0]}-"
            f"{target[1]}. Rewrite it at that length by slowing the scene down: bodies, objects, "
            "sounds and the quoted dialogue. Add no new facts, people or outcomes. Keep any '*WAH!' aside. "
            f"Return only the rewritten part.\n\n{text}")


def outline_prompt(parts: int, account: str, cast: str, hints: str) -> str:
    """`account` is already split into numbered parts; the model only names and sums them up."""
    return ("Plan an archive article from this session account. It is already split into exactly "
            f"{parts} numbered parts, in order. JSON: {{\"parts\": [{{\"heading\": a short evocative heading, "
            "\"beats\": 2-4 sentences on what happens in this part, covering its LAST lines too, \"lines\": "
            "[the 1-3 spoken lines that define the part, copied from that part with the speaker's character "
            "name]}]}, one entry per numbered part, same order. Do not move beats between parts.\n"
            f"Cast: {cast}\n" + (f"Filer's hints: {hints}\n" if hints else "") + f"\nACCOUNT:\n{account}")


APPARATUS = (
    "From this article plan, write JSON with keys: \"title\" (a fuller headline), \"summary\" (40-80 "
    "words, no asides), \"outcome\" (1-2 sentences: where things stand, may be unresolved), \"status\" "
    "(one sentence: what is filed and what is unresolved), \"aftermath\" (one paragraph: standing, materiel, "
    "exposure), \"waluigiAssessment\" (Waluigi's verdict: 2-4 numbered findings then one recommendation, "
    "limited to what the account establishes), \"notableFeatures\" (5-8 one-line hooks), \"imageCaption\", "
    "\"image_alt\" (a literal description of a lead picture), \"tags\" (3-5 short strings)."
)
