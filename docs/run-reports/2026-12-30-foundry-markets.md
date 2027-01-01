# Markets in Foundry, 2026-12-30

A GM can build a market of stalls in Foundry, with limited stock, limited keeper
money and special coins. How to use it: [CUSTOM_SHOPS.md](../CUSTOM_SHOPS.md).

```
CREATED
  Reputation-Matrix2/Foundry/mass_import/scripts/market-stalls.js    goods, stock, restock, removal
  Reputation-Matrix2/Foundry/mass_import/scripts/market-money.js     special coins, sheet row, money changer
  Reputation-Matrix2/Foundry/mass_import/scripts/market-windows.js   market maker and market square
  Reputation-Matrix2/Foundry/mass_import/styles/market.css
  tools/build-foundry-market-data.mjs, tools/tests/test-market-stalls.mjs

EDITED
  Reputation-Matrix2/Foundry/mass_import/module.json                 1.10.0 -> 1.11.0, socket for "Show to players"
  Reputation-Matrix2/Foundry/mass_import/scripts/mass-import-core.js loads the markets; exports them as their own list
  Reputation-Matrix2/Foundry/mass_import/README.md, docs/CUSTOM_SHOPS.md, README.md
  tools/sheets-suite.py                                              saves and publishes markets; rebuilds goods and coins;
                                                                     fixes --git-sync, which could never commit
  tools/tests/test-sheets-suite.py
  tools/tests/test-mass-import-module.mjs                            one check now counts only the importer stylesheet

GENERATED
  Reputation-Matrix2/Foundry/mass_import/data/market-goods.json, market-coins.json, scripts/market-core.js
  Reputation-Matrix2/Foundry/mass_import.zip
```

Events filed: none. XP awarded: none.

## Verification

- `test-market-stalls.mjs`, `test-custom-shops.mjs`: all passed. `test-mass-import-module.mjs`: 268 ok, 0 failed.
- `test-sheets-suite.py`: 151 ok, 7 failed. The same 7 fail with the code before this change
  (packet contents, Salam's level, one folder, a Windows path).
- A coin item kept its amount and its kind through export, split and combine.
- Data generator and module zip `--check`: current.
- Both windows and the sheet's coin row were checked in a browser with Foundry's own
  stylesheets and sample stalls.
- The GM confirmed that Item Piles prices work in the live world.
- In the live world the GM created an 8-stall market, and the world export carried it. Its shops
  opened behind the market window; they are now lifted to the front, not yet confirmed live.
- Not tested in a live world: bringing a saved market back, trading with special coins, the
  money changer, "Show to players", a player's login.
