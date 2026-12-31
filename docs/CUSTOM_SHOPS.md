# Custom shops

Make a shop, send its link, and let players buy items into Foundry.

1. Open **Make a Shop** in the warehouse (`Reputation-Matrix2/app/pages/shop/shop-maker.html`).
2. Type a name and location. "Midlands Fruit Market" stocks fruit from its name
   alone; add notes or tick kinds of goods to steer it. **Stock the shop** needs
   no AI. **Stock with LM Studio** goes through the workflow bridge
   (`start.py --workflow`) and can invent items; if the model does not answer,
   the shop is stocked the ordinary way and says so.
3. Adjust prices, limits and items, then **Copy link**.
4. Players open the link, fill a basket and get an order code (`WMARKET1.…`).
5. They paste the code into Foundry chat (module 1.10+). The GM picks the
   character and charges, gives it free, or declines.

## Worth knowing

- The link *is* the shop: nothing is stored on a server. A changed shop has a
  new link, and old links keep showing the old stock.
- There is no shared stock count. "Limit per order" applies to each order.
- The GM's approval is the check on prices: an order code can be edited by a
  determined player, so read the total before charging.
- Links name goods by id. Never rename or remove an id in
  `Reputation-Matrix2/data/custom-shops/staples.json`; add new rows instead.

## Files

| File | What it does |
| --- | --- |
| `market.html`, `app/pages/shop/market.js` | the page a link opens |
| `app/pages/shop/shop-maker.html`, `shop-maker.js` | the GM's maker |
| `app/pages/shop/market.css`, `market-theme.js` | layout, plus the reader's site theme and skin; colours come from `app/styles/waluipedia.css` |
| `app/pages/shop/market-core.js` | choosing stock, links, order codes |
| `data/custom-shops/staples.json` | everyday goods, priced in copper |
| `Foundry/mass_import/scripts/market-orders.js` | chat card, coins, items |

Test: `node tools/tests/test-custom-shops.mjs`
