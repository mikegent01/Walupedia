# Run report — dossier XP sort

## Files created or edited

CREATED
  docs/run-reports/2026-12-28-dossier-xp-sort.md  this report

EDITED
  Reputation-Matrix2/app/pages/standalone/xp.html  +18/−4; keeps the dossier sort menu synchronized with `ENTRY_STATE` and extracts the entry-order helper
  tools/tests/test-xp-standalone.mjs  +29; adds XP-gained ordering, menu synchronization, and date-sort regressions (now 10 checks)

GENERATED (do not hand-edit)
  None. No JSON, shard, bundle, or authoritative XP total was changed.

## Events filed

None. This is a dossier display fix only.

## XP awarded

**No XP awarded this run.** No player total, level, entry count, `XP_SUMMARY`, or authoritative `PLAYERS` entry was changed.

The dossier’s default `xp` mode sorts entries by XP gained descending. For the displayed Archie entries, the first four values are **1,200, 900, 850, and 800 XP**. The menu now reflects the active mode instead of displaying “newest first” while the entries use another ordering. Timeline, newest-first, and category options retain their existing behavior.

## Verification

- `node tools/tests/test-xp-records.mjs` — **PASS, 16 checks**.
- `node tools/tests/test-xp-root-integration.mjs` — **PASS, 5 checks**.
- `node tools/tests/test-xp-standalone.mjs` — **PASS, 10 checks**.
- `node tools/tests/test-events-battles-pages.mjs` — **PASS**.
- Rendered JSDOM sort check — **PASS**: the menu and entry order agree after rerendering, and the Archie entries begin with 1,200/900/850/800 XP.
- Online and offline standalone JSDOM assertions — **PASS**.
- Inline script syntax checks and `git diff --check` — **PASS**.

## Not done / open

- Validation used JSDOM, not a real-browser automation run.
- The alternate legacy `xp-ledger-final.html` remains unchanged; the root-linked `xp.html` dossier is the maintained integration target.
- Existing source-ledger reconciliation and date-format drift remain separate from this display-only fix.
