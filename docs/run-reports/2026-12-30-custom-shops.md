# Custom shops, 2026-12-30

A shop can now be shared as a link; buyers' order codes deliver items in Foundry.
How to use it: [CUSTOM_SHOPS.md](../CUSTOM_SHOPS.md).

```
CREATED
  market.html                                          the page a shared link opens
  Reputation-Matrix2/app/pages/shop/market.js, .css    storefront and shared styles
  Reputation-Matrix2/app/pages/shop/shop-maker.html, .js   the GM's maker
  Reputation-Matrix2/app/pages/shop/market-core.js     stock choice, links, order codes
  Reputation-Matrix2/data/custom-shops/staples.json    133 everyday goods, priced in copper
  Reputation-Matrix2/Foundry/mass_import/scripts/market-orders.js   chat card, coins, items
  tools/tests/test-custom-shops.mjs, docs/CUSTOM_SHOPS.md

EDITED
  Reputation-Matrix2/Foundry/mass_import/module.json, scripts/mass-import-core.js   1.9.6 -> 1.10.0, loads market-orders.js
  Reputation-Matrix2/Foundry/mass_import/README.md     1.10 section
  Reputation-Matrix2/app/pages/shop/shop.html          "Make a Shop" link
  README.md                                            guide index row

GENERATED
  Reputation-Matrix2/Foundry/mass_import.zip           tools/build-foundry-module-zip.py
```

Events filed: none. XP awarded: none.

## Verification

- `test-custom-shops.mjs`: all passed. `test-mass-import-module.mjs`: 268 ok, 0 failed.
- `check-page-assets.py`, `check-css-coverage.py`, module zip `--check`: pass.
- `test-sheets-suite.py`: 4 failures; the same 4 appear in a copy without this change.
- Browser: made a shop, opened its link, checked out, approved the order card with a stand-in
  character. The LM Studio route was tested through the real bridge with a stand-in model.
- Not tested: a live Foundry world, a real LM Studio model, the public link (not published yet).

## Restyle, same day

The maker and storefront now load `app/styles/waluipedia.css` and follow the reader's site theme and skin.
Edited: `market.html`, `shop-maker.html`, `shop-maker.js`, `market.js`, `market.css`, `docs/CUSTOM_SHOPS.md`.
Created: `app/pages/shop/market-theme.js`. Existing shop links still work; the link format did not change.
