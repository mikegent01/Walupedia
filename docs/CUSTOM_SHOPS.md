# Shops and markets

Two ways to sell things to players:

- **A market in Foundry**: many stalls with live stock and shopkeepers whose
  money can run out. Use this at the table.
- **A shop link**: one shop on a web page, no Foundry needed to browse it. Use
  this between sessions.

## A market in Foundry

Needs the modules *Item Piles*, *Item Piles: D&D 5e* and *Waluipedia Mass
Import* 1.11 or later.

1. In the Actors sidebar, click **Markets**.
2. Name it, choose how many stalls, tick kinds of goods or leave all unticked.
   Pick a **local coin** if goods should also have a price in it.
3. **Roll stalls**. Change any name, number of goods, price percentage, dearest
   item or starting money; reroll or remove single stalls.
4. **Create market**. The market square opens, and a card with **Visit market**
   goes to chat. **Show to players** opens the square on their screens.

Players click a booth to trade as their selected token, or else as their own
character. A GM must be logged in for trades to go through.

- Buying adds to a keeper's money and selling loot uses it up. At zero the booth
  says "Not buying" but still sells. With no goods left it says "Sold out".
- **Restock** refills goods and money to where they started. **Reroll** replaces
  everything on that stall's shelves.
- The **Money Changer** swaps any coin for any other at the site's rates, plus 5%.
- **Remove market** deletes its stalls and their tokens, and nothing else.
- **Sync:** each market's goods, stock and money are saved to
  `Reputation-Matrix2/data/markets/<world>.json` when the world exports itself
  and `start.py` is running. The last ten removed markets stay there too. If one
  is missing from the world, the **Markets** window shows **Bring back**. The
  Sync button itself never changes a market.
- New goods, prices or exchange rates on the site reach the market maker on the
  next suite pass; reload Foundry to see them.
- An item with no price is **Free** in any Item Piles shop. Market stalls never
  have one; for a shop you build by hand, tick *Hide Items With Zero Cost*.

## A shop link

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
| `Foundry/mass_import/scripts/market-stalls.js`, `market-money.js`, `market-windows.js` | markets in Foundry |
| `tools/build-foundry-market-data.mjs` | copies goods, coins and `market-core.js` into the module; run it after changing any of them |

Tests: `node tools/tests/test-custom-shops.mjs`, `node tools/tests/test-market-stalls.mjs`
