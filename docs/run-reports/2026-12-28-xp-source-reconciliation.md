# Run report — XP source reconciliation

## Files created or edited

CREATED
  Reputation-Matrix2/app/core/xp-records.js  481 lines; classic-script/UMD source collector, alias-safe resolver, one-to-one dossier views, routes, inline JSON extraction, and signed XP formatting
  tools/tests/test-xp-records.mjs            194 lines; 15 focused resolver/source checks
  tools/tests/test-xp-root-integration.mjs   105 lines; 5 actual root-helper integration checks
  tools/tests/test-xp-standalone.mjs          60 lines; 3 standalone alias-navigation checks
  docs/run-reports/2026-12-28-xp-source-reconciliation.md  this report

EDITED
  index.html                                +172/−62; loads the shared resolver, aggregates events/battles/major battles, preserves record-kind buckets, separates Dan identities, labels previews, normalizes legacy categories, and renders signed adjustments
  Reputation-Matrix2/app/pages/standalone/xp.html  +180/−4; loads the resolver, adds read-only source reconciliation and direct links, snapshots the startup roster, and follows explicit aliases only for empty article-key panels
  Reputation-Matrix2/data/stores/battles/material/other.json  +106; preserves the two bundle-only records `battle_of_cinder_bridge_crossing` and `skirmish_at_relay_node_seven`
  Reputation-Matrix2/data/stores/manifest.json  +7/−3; battles n/order/shards now describe 75 records

GENERATED (do not hand-edit)
  Reputation-Matrix2/data/battles.json  regenerated from the repaired shards; no resulting Git diff

No generated event, character, commentary, or major-battle bundle has a Git diff.

## Events filed

None. The two battle records above were already present in the generated bundle; this run restored their shard/manifest representation rather than inventing new canon.

## XP awarded

**No XP awarded this run.** No authoritative `XP_SUMMARY`, standalone `PLAYERS`, or event/battle `xpAwards[]` value was edited or reconciled into a dossier total.

The read-only source audit contains 682 rows and 196,770 source XP. The root aggregate has 123 record buckets, 141 identities, and 263 record-only preview rows. The standalone browser runtime queue has 400 confirmed matches, 199 pending rows, 37 review rows, and 46 unmatched rows. These are reconciliation states, not new ledger awards.

## Index and links

- Root `#/xp` renders the source aggregate; event and battle panels include canonical battle award records and legacy `amount`/`type` rows.
- Standalone source rows and entry titles link to `../../../../index.html#/article/...` or `#/mbattle/...` as appropriate.
- Empty article-key aliases follow the archive's explicit `XP_SUMMARY` mappings only when the target dossier is populated. Raw `dan`, `originaldan`, and `feywarddan` remain distinct.
- Negative XP is displayed with one sign (for example, `-150 XP`), with valid rail widths and an `XP adjustment` label.

## Verification

- `node tools/tests/test-xp-records.mjs` — **PASS, 15 checks**.
- `node tools/tests/test-xp-root-integration.mjs` — **PASS, 5 checks**.
- `node tools/tests/test-xp-standalone.mjs` — **PASS, 3 checks**.
- `node tools/tests/test-events-battles-pages.mjs` — **PASS**.
- `python3 tools/build-json-stores.py --check` — **PASS**.
- Full root `index.html` JSDOM boot over local HTTP — **PASS**: 156 events, 75 battles, 57 major battles; `#/xp` rendered with no application DOM errors.
- Online standalone JSDOM assertions — **PASS**: 682 rows, 46 unmatched, five alias redirects, 90 direct entry links, unchanged dossier fields after source reload, and stable buckets after a deliberate later dossier mutation.
- Offline standalone JSDOM assertions — **PASS**: explicit unavailable state, zero loaded rows, Dan remains 3,910 XP/17 entries, and no offline alias guessing.
- Negative battle-card route audit — **PASS**: no `NaN`, no `+-` in XP cards, and no negative CSS share.
- Inline script `node --check` for both HTML files and `node --check` for the shared module — **PASS**.
- `git diff --check` — **PASS**.

## Cross-system updates

XSYS wahwire — n/a; no new event, battle, article, or other canon filing was made.
XSYS pond_patrol / diet / dynasty / map / technology / sheets — n/a; no new filing or status change triggered them.
XSYS battles — repaired the existing shard representation of `battle_of_cinder_bridge_crossing` and `skirmish_at_relay_node_seven`; no narrative or XP values changed.

## Not done / open

- 46 source rows remain unmatched because they name people, groups, or units with no unique standalone dossier. They are shown for review; no name-based or display-name guess was made.
- The pre-existing `applyEbottPart3RecentXp()` bootstrap still runs before the new roster snapshot and retains its existing dashboard behavior. The new loader does not recalculate dossier XP, levels, entries, or progression bars; later imports cannot reclassify its snapshot.
- Pre-existing manifest `n` metadata drift remains: events 155 versus order 156, characters 277 versus order 278, and commentaries 39 versus order 40. Shard IDs, manifest orders, and generated bundle IDs all agree; these unrelated `n` values were not rewritten.
- `Reputation-Matrix2/app/pages/standalone/xp-ledger-final.html` remains unchanged as the alternate 111-player legacy ledger. The maintained, root-linked 191-player `xp.html` is the integration target; no merge or deletion was performed.
- Validation used JSDOM with local HTTP and blocked external resources, not a real browser automation run. No real-browser validation was available in the environment.
