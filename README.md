# gatimarescu-data

Daily shop prices for the Gatimarescu app: every price each store of Lidl, Kaufland, Penny, Carrefour, Auchan,
Mega Image and Profi reported to the Romanian price monitor, for a list of basic food ingredients, with the day it
was reported. One file per chain. Shop and price data only: no app code, accounts or personal data.

## Files

Published every day to the **`data` branch** (one commit, history replaced each time):

| File | Content |
| --- | --- |
| `offers-<chain>.json` | prices per store, compact layout v3 (see `scripts/refresh-prices.mjs`) |
| `meta.json` | when each chain file was made and the days its prices cover |
| `recipes/` | the app's recipes, copied from `recipes/` on `main`; sources and credits in `recipes/RECIPES.md` |

Raw address: `https://raw.githubusercontent.com/awreeoh/gatimarescu-data/data/offers-lidl.json` (and the other chains).

## How it is made

`.github/workflows/prices.yml` runs daily (and by hand with "Run workflow"). For each chain it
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
