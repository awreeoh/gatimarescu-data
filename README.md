# gatimarescu-data

Daily shop prices for the Gatimarescu app: every price each store of Lidl, Kaufland, Penny, Carrefour, Auchan,
Mega Image and Profi reported to the Romanian price monitor, for a list of basic food ingredients, with the day it
was reported. One file per chain. Shop and price data only: no app code, accounts or personal data.

## Files

Published every day to the **`data` branch** (one commit, history replaced each time):

| File | Content |
| --- | --- |
| `offers-<chain>.json` | prices per store, compact layout v3 (see `scripts/refresh-prices.mjs`) |
| `brands-<chain>.json`, `brands-index.json` | brand products (Tuborg, Milbona, Coca-Cola…) with each store's price, and one search index; layout below |
| `meta.json` | when each chain file and the search index were made, the days the prices cover, and `files`: a mark for `stores.json` and each file in `recipes/` that changes with it. The app asks for this file each time it is opened |
| `stores.json` | every store with its address and hours, copied from `data/stores.json` on `main` |
| `recipes/ingredients.json` | the ingredients recipes are made of, with how long they keep |
| `recipes/products.json` | the products people pick from in the app, with their brands; edited in the recipe dashboard |
| `recipes/` | the app's recipes, copied from `recipes/` on `main`; sources and credits in `recipes/RECIPES.md` |

Raw address: `https://raw.githubusercontent.com/awreeoh/gatimarescu-data/data/offers-lidl.json` (and the other chains).

## Brand files and search index

`brands-<chain>.json` (v 2): every product of the chain that has a brand, with each store's own price. `groups`, `brands`, `names`,
`promos`, `dates`, `everyday` are text lists; `stores` is `[id, name, address, lat, lon]`;
`products` is `[productId, groupIdx, brandIdx, nameIdx, size, unit, everydayIdx]` (unit 0 none, 1 grams, 2 millilitres; a multipack is its
total; everydayIdx points into `everyday`, -1 for none; the same product has the same productId in every chain);
`offers` is `[productIdx, price, dateIdx, promoIdx, runs]` (promoIdx -1 for none): one entry per price, `runs` = `[start, len, start, len...]`
are the store indexes that charge it (most chains charge the same price in nearly every store).
The brand is the feed's brand field, or a brand found in the product name (`scripts/brands.mjs`); name and pack size are the shop's own.

`brands-index.json`: one search index over all chains: `products` = `[productId, nameIdx, brandIdx, groupIdx, size, unit, chainBits, everydayIdx]`
(bit i of chainBits = `chains[i]` reports it).

`catalog/everyday.json` lists the app's everyday products used to fill `everyday`; `scripts/lib/everyday-match.mjs` decides which one a product is
(milk is only milk, not chocolate with milk). After changing it run `node scripts/check-everyday.mjs brands-index.json`.

## How it is made

`.github/workflows/prices.yml` runs daily at 21:30 UTC (and by hand with "Run workflow"). For each chain it
1. reads the chain's product catalog from Monitorul Prețurilor and picks the products that match the ingredient rules
   (`scripts/price-rules.mjs`, `scripts/price-rules-more.mjs`),
2. asks for each store's reported price in 5 km circles around the chain's stores (`data/stores.json`),
3. keeps one price per store, ingredient and pack size, with its date. **No medians or estimates.**

Then `scripts/clean-offers.mjs` drops wrong matches (canned meat as beef), packs with no readable size, stores whose position
contradicts their name, and impossible prices; `scripts/publish-prices.mjs` keeps a chain's previous file when its new one
is missing or incomplete.

## Sources and licences

- Prices: Monitorul Prețurilor (monitorulpreturilor.info), Consiliul Concurenței, as reported by the chains.
- `data/stores.json`: store locations from All the Places (CC0) and © OpenStreetMap contributors (ODbL).
- `recipes/recipes-wikibooks.json`: adapted from Wikibooks, CC BY-SA 4.0. `recipes/recipes-public-domain.json`: public domain.
  Every recipe links to its original page; see `recipes/RECIPES.md`.
- The scripts in this repository are provided as they are.
