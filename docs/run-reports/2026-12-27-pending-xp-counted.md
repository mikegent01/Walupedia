# Run report — pending XP counted

## Decision

The table confirmed that every pending (record-only) award counts as real XP.

## Files

CREATED
  tools/post-pending-xp.mjs   lists pending awards; `--write` counts them, `--check` fails if any remain

EDITED BY THAT TOOL
  Reputation-Matrix2/app/pages/standalone/xp.html   183 dossier entries, totals, levels
  index.html                                        `XP_SUMMARY` totals, `XP_EVENT_AWARDS` registry rows

EDITED BY HAND
  xp.html                          "newest first" follows filing order; undated Prior Ledger rows sort last
  app/core/xp-records.js           `control` matches `technique`; `mirrorIds` marks a duplicate filing
  docs/SESSION_FILING_PROCESS.md   how to count awards once confirmed
  tools/tests/test-xp-standalone.mjs   new expectations, three new checks, tolerant of CRLF checkouts

GENERATED
  Seven player sheets under `actors/worlds/midlands/Players/` (XP), `data/sheets.json`

## XP awarded

183 awards, 47,360 XP, 27 characters. Archie 21,030 → 24,550 (level 7).

- 14 battle rows repeat the Imp Ambush event's awards and were not counted twice.
- Kyrn's 180 was already in the ledger under another category and was not added.
- The index had already counted *The Box at the Cottage Door* and *The Guard With No Name*
  (Archie 21,270 there, 21,030 on the XP page). Both ledgers now agree.

## Removed from Archie (GM ruling)

Eight entries, 1,730 XP: Dossier Filed 130, Core Disaster Inc. Members 70, and the battle-record
rows for Syndicate Showdown 330, Tea Party Incident 150, Shattering of the Shadow Anchor 150,
The Dinner's Climax 150, Mazebound Grove 330 and The Vow Ceremony 420.
24,550 → 22,820 (level 6; level 7 needs 23,000).

The GM then ruled that Archie earned the 500 XP for *Thornbury's Field Journal* (a review row):
22,820 → 23,320, level 7. *The Decoded Letter* (500) stays uncounted.

## Removed from Eager (GM ruling)

Dossier Filed 130 and the second copy of The Hidden Hall 320. 7,500 → 7,050 (still level 5).

## Hidden Hall doubles removed (GM ruling)

No level changed: waluigi 18581 → 18498; markop 42849 → 42499; remi 35958 → 35598; greent 13690 → 13340; theoracle 39670 → 39340; rattles 1730 → 1550; pierceanamatar 2280 → 1940; wario 22190 → 21850.

## Open

- Awards for people with no dossier stay unmatched.
- "Review" rows (registry awards with no exact dossier match) were not counted.
- `promote-player-sheets.py` rewrites the midlands manifest rows for Wario and Salam to `Players/`
  although their files are in `Disaster Inc/`; that side effect was reverted.
