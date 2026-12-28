# Run report — Student Encampment latest XP

## Files created or edited

CREATED
  docs/run-reports/2026-12-28-student-encampment-latest-xp.md  this report

EDITED
  Reputation-Matrix2/app/core/xp-records.js  +5/−3; preserves each source record's bundle filing index as `recordOrder`
  Reputation-Matrix2/app/pages/standalone/xp.html  +90/−6; makes Latest XP Added source-aware, labels pending/review previews, collapses confirmed mirrors, adds direct record links, and retains the embedded offline fallback
  tools/tests/test-xp-records.mjs  +11; adds filing-order and registry-only fallback coverage (now 16 checks)
  tools/tests/test-xp-standalone.mjs  +85; adds five regressions for all event articles, the Student Encampment feed, direct links, duplicate prevention, and offline fallback (now 8 checks)

GENERATED (do not hand-edit)
  None. No JSON bundle or shard was regenerated or edited.

## Events filed

None. Inspected the existing event only:

EVENT  the_student_encampment_the_flaming_tree_and_the_underground_precinct — “The Student Encampment, the Flaming Tree, and the Underground Precinct”
  date      5 Aethel, 1040 BF
  route     #/article/the_student_encampment_the_flaming_tree_and_the_underground_precinct
  source    Reputation-Matrix2/data/events.json and its existing event shard
  awards    4 existing `xpAwards[]` rows / 1,060 source XP

## XP awarded

**No XP awarded this run.** No player total, level, entry count, `XP_SUMMARY`, or authoritative `PLAYERS` entry was changed.

The four existing event-only awards inspected were:

| Character | `xpKey` | Category | XP | Status |
|---|---|---|---:|---|
| Markop | `markop` | social | 360 | Filed on event only; pending dossier reconciliation |
| Remi | `remi` | exploration | 280 | Filed on event only; pending dossier reconciliation |
| Archie | `archie` | social | 240 | Filed on event only; pending dossier reconciliation |
| Green T | `greent` | social | 180 | Filed on event only; pending dossier reconciliation |
| **Total** | | | **1,060** | Existing source previews; not added to authoritative totals |

The standalone Latest XP Added feed now renders these four cards first in filing order, with pending labels and direct source links. Confirmed source mirrors replace their embedded cards rather than duplicating them. Offline mode continues to use the embedded ledger without fetching sources.

## Other event articles checked

Structured audit of all **156** records in `Reputation-Matrix2/data/events.json`:

| Audit group | Count | Disposition |
|---|---:|---|
| Records with `xpAwards[]` | 42 records / 221 award lines | Every line is preserved by the source collector |
| Records with `xpAwards[]` but no root registry event key | 40 records | Remain pending/review source awards; no totals promoted |
| Registry awards without record `xpAwards[]` | 72 records | Remain registry-backed review rows |
| Both record and registry awards | 2 records | Existing drift left for source review; no blind merge |
| Neither record nor registry awards | 42 records | No XP invented |

The five newest event articles were checked individually:

| Event ID | Record awards | Registry awards | Result |
|---|---:|---:|---|
| `the_regal_chessboard_mount_ebott_and_the_marsh_broadcast` | 0 | 0 | No XP filed; nothing added |
| `the_burnt_manor_second_half_hawkeye_and_the_puppet_dan` | 0 | 0 | No XP filed; nothing added |
| `the_royal_draw_smothered_mate_and_the_cosmic_jesters_extraction` | 0 | 0 | No XP filed; nothing added |
| `the_evil_purple_door_bones_and_the_crowded_square_brawl` | 4 | 0 | Four pending source previews preserved |
| `the_student_encampment_the_flaming_tree_and_the_underground_precinct` | 4 | 0 | Four pending source previews preserved |

The collector regression checks every event's award count, not just the named event. The existing **46 unresolved source rows** remain unmatched for review; no identity was guessed.

## Index and links

- Online Latest XP Added: ✓ four Student Encampment cards rendered first.
- Direct event links: ✓ all four cards target `#/article/the_student_encampment_the_flaming_tree_and_the_underground_precinct` through the root Router.
- Card navigation: ✓ clicking a rendered card opens the corresponding dossier.
- Offline fallback: ✓ embedded latest-XP entries remain available when source loading is unavailable.
- Authoritative totals: unchanged; source previews are labeled rather than silently counted as confirmed ledger XP.

## Verification

- `node tools/tests/test-xp-records.mjs` — **PASS, 16 checks**.
- `node tools/tests/test-xp-root-integration.mjs` — **PASS, 5 checks**.
- `node tools/tests/test-xp-standalone.mjs` — **PASS, 8 checks**, including all 156 event records and their 221 award lines.
- `node tools/tests/test-events-battles-pages.mjs` — **PASS**.
- Rendered online standalone JSDOM assertions — **PASS**: 12 latest cards, four Student Encampment cards, correct values/labels/links, card navigation, and unchanged dossier fields after source reload.
- Rendered offline standalone JSDOM assertions — **PASS**: unavailable source state, Dan remains 3,910 XP/17 entries, and no offline alias guessing.
- Root JSDOM boot — **PASS**: 156 events, 75 battles, 57 major battles, 682 source rows; no application errors.
- Inline script syntax checks, shared module `node --check`, and `git diff --check` — **PASS**.
- `python3 tools/build-json-stores.py --check` — **PASS** for shard/bundle IDs and order; the pre-existing manifest `n` metadata drift remains documented below.
- `python3 tools/check-all.py` — **NOT GREEN**: the wrapper reported 27 failures in unrelated suites (local paths, exhibits, Foundry packets, map tests, and others). None of the focused XP checks above failed. The wrapper also touched `actors/changes/spoils-midlands.json` during its run; that unrelated generated change was restored and is not part of this diff.

## Not done / open

- The four awards remain pending until the table confirms them. This run deliberately did not rewrite authoritative XP totals; confirming them is a separate ledger decision.
- The repository still has mixed legacy `dateSort` schemes. The online feed uses bundle filing order for source rows and does not attempt a global clock reconciliation.
- JSDOM validation is not real-browser validation; no real-browser automation run was available.
- The broader `check-all.py` failures were not repaired in this scope; two also reflect missing `jsdom` dependencies (alliance cache and map lenses).
- Registry rows without a corresponding record cannot derive filing order (`recordOrder: -1`); they remain in the feed but are not assumed to be the newest records.
- Existing shard/bundle descriptive drift and the unresolved Toad Lee/Frog God/Mount Ebott mismatches were not silently repaired. They still need source review before any bundle regeneration.
- Pre-existing manifest `n` metadata drift remains (events says 155 while its order and generated bundle contain 156; characters and commentaries have similar stale counts). No generated JSON was hand-edited or regenerated to hide that drift.
- The chronological `dateSort` normalization question remains open; this change intentionally does not re-date legacy records.
