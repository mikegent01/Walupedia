# 2027-01-01 — King Dedede's Open Letter: date, art, and bundle repair

**Run purpose:** date `king_dededes_dreamland_letter_and_kirbys_visit`, illustrate
it, and get the record out of the hand-appended bundle tail and into the shard
store so `build-json-stores.py --check` passes again.

## Files created or edited

CREATED
```
Reputation-Matrix2/assets/images/events/dedede-paradise-letter/dpl-01-throne-tirade.jpg       lead plate, 1024×1024, 200 KB
Reputation-Matrix2/assets/images/events/dedede-paradise-letter/dpl-02-kirby-in-the-doorway.jpg §II plate, 1024×1024, 192 KB
Reputation-Matrix2/assets/images/events/dedede-paradise-letter/dpl-03-the-only-witness.jpg     §III plate, 1024×1024, 218 KB
Reputation-Matrix2/data/stores/commentaries/king_dededes_dreamland_letter_and_kirbys_visit_commentary.json   1 record, new shard
docs/run-reports/2027-01-01-dedede-paradise-date-and-art.md                                   this report
```

EDITED
```
Reputation-Matrix2/data/stores/events/material/1040-aethel.json   + the event record (dated, era, timeCode, image, imageCaption, 2 inline figures) — 41 lines
Reputation-Matrix2/data/stores/commentaries/the_student_encampment_…_commentary.json  bundle→shard sync (30 lines) + 6 section ids/icons
Reputation-Matrix2/data/stores/commentaries/king_dededes_…_commentary.json            3 section ids/icons + `filed`
Reputation-Matrix2/data/stores/events/the_student_encampment_…json                    bundle→shard sync (30 lines)
Reputation-Matrix2/data/stores/manifest.json              + 2 ids (order + shards), events 156→157, commentaries 40→41
Reputation-Matrix2/data/props.json                        + prop_dedede_dreamland_letter (letter, 1 exhibit, 15 lines)
Reputation-Matrix2/app/styles/systems/exhibits.css        + .pd--report rule (9 lines) — see drive-bys
tools/rnn-scripts/pending-news-articles.json              + 1 id (pending now 7/10)
```

GENERATED (do not hand-edit — rebuilt by `tools/build-json-stores.py --build`)
```
Reputation-Matrix2/data/events.json        157 records
Reputation-Matrix2/data/commentaries.json  41 records
```

## Events filed

```
EVENT  king_dededes_dreamland_letter_and_kirbys_visit — "King Dedede's Open Letter
       from Paradise (and Kirby's Unannounced Visit)"
  date      5 Aethel, 1040 BF — afternoon; the tape carries no clock reading, only
            Kirby's satisfied afternoon, so the hour is inferred
  timeCode  TC:1040-09-05T14:30/MAT
  era       1040 BF · Aethel — Dreamland
  plane     Dreamland      category  Royal Correspondence & Domestic Incidents
  location  King Dedede's Throne Room, Dreamland
  parties   king_dedede, kirby  (both ids resolve)
  length    790-word account / 103-word aftermath / 234-word assessment
  art       lead dpl-01-throne-tirade + 2 inline section plates
  exhibits  prop_dedede_dreamland_letter (letter, wired by the existing [[prop:…]] marker)
  status    unresolved by canon design — the record cuts off at the final inhale
  route     #/article/king_dededes_dreamland_letter_and_kirbys_visit
```

**Why 5 Aethel 1040 BF.** The record is present-tense and carries no date of its
own. It is the newest filing in the archive, behind
`the_coconut_gun_and_the_house_of_death` (5 Aethel, 1040 BF, 20:00 MAT), and the
world clock is 5 Aethel, 1040 BF. The only time evidence inside the record is
Kirby's "someone completely satisfied with his afternoon", so the event is placed
on the same day, in the afternoon, at 14:30 — an inferred hour, not an invented
one, and deliberately inside the current clock (no `laterDated` flag needed).
Dreamland runs on the Material calendar; there is no pocket clock registered for
it in `calendarMeta.json`.

## Art

Three plates, generated from the two canon portraits passed as references
(`portraits/king_dedede.jpg`, `portraits/kirby.jpg`) — no figure described from
scratch, no scene image passed as a background reference.

| Slot | Plate | Cast reference |
|---|---|---|
| lead | `dpl-01-throne-tirade.jpg` | king_dedede |
| §II "S-sir!! He's here!" | `dpl-02-kirby-in-the-doorway.jpg` | king_dedede + kirby |
| §III "Don't Do the Friggin' Thing!" | `dpl-03-the-only-witness.jpg` | kirby |

Every plate was viewed after generation. No in-image lettering was required:
the letter itself is carried by the exhibit prop, and the parchment in the plates
is deliberately illegible scribble rather than generated text.

## XP

No XP awarded this run. Nothing was reconciled against the ledger.

## Index / RNN

- Home feed: dynamic, unchanged on purpose — `latestUpdate` / `featuredArticle`
  still point at `the_student_encampment_the_flaming_tree_and_the_underground_precinct`.
- SITE_UPDATES: not touched (see open items).
- RNN pending: 7/10 — `king_dededes_dreamland_letter_and_kirbys_visit` appended.

## Drive-bys found while verifying (all required to get the checks green)

1. **The two newest records were only in the bundles.** `events.json` and
   `commentaries.json` each carried one id that no shard had, spliced in at
   2-space record indentation. `build-json-stores.py --check` failed on order.
   Both records now live in shards and in `manifest.json`, and the rebuild
   re-indents them to the bundle's canonical format (content identical — checked
   record-by-record against `HEAD`).
2. **The student-encampment shard was stale.** Its bundle copy was newer than the
   shard (the last session's event and commentary had been hand-edited into the
   bundle after splitting). The bundle copy was written back into the shard
   first, so the rebuild could not silently revert the last session's prose.
3. **`[[prop:prop_dedede_dreamland_letter|open letter]]` pointed at no prop.**
   The letter exhibit now exists.
4. **Commentary sections had no `id`.** 3 on the Dreamland cut, 6 on the
   student-encampment cut; `check-commentaries.py --strict` now passes.
5. **`.pd--report` had no CSS rule** while a `report`-kind prop
   (`prop_burnt_manor_sweep_manifest`) was already in the store, failing
   `check-exhibits.py`. A typed-report rule was added next to `.pd--note`.

## What is not done / open

- `mainPage.json` `latestUpdate` / `featuredArticle` / `campaignCovers` were not
  re-pointed at this article; it is a Dreamland desk filing, not a campaign
  session, and promoting it would push the current session off the front page.
  Say the word and it is a one-line change.
- No `SITE_UPDATES` entry was prepended in `index.html` for the same reason.
  `check-home-feed.py`'s existing SITE_UPDATES warning (ghost train vs student
  encampment) is untouched and predates this run.
- No `keyEvents` backlink was added to `king_dedede` or `kirby`
  (`check-story-growth.py` suggests it, exit 0): the event changes neither
  character's status, custody, grief nor last-seen, and a naked reciprocal link
  fails the guide's usefulness test.
- The morning hour in which Dedede began drafting is not established; the
  record only supports "afternoon".
- Dreamland has no plane→world mapping in `tools/storelib.py`, so the shard
  classifier files this record under `material`. Correct for the 1040 BF
  calendar, worth a note if Dreamland filings ever grow into their own world.
