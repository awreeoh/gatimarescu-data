// Sanity checks on the brand files of a daily run, all chains at once (rewrites the files in place).
// Drops: stores whose position does not fit their name's town, and prices far from what the same product
// costs elsewhere (a misread price, not a real offer). Medians are only used to filter, never shown.
// Usage: node scripts/clean-brands.mjs dist/brands-lidl.json dist/brands-penny.json ...
import { readFile, writeFile } from 'node:fs/promises';
import { misplaced, townTable } from './lib/monitor.mjs';
import { decodeOffers, encodeOffers } from './lib/brandfile.mjs';
import { label } from './lib/label.mjs';

const files = process.argv.slice(2);
const sets = await Promise.all(files.map(async (f) => { const d = JSON.parse(await readFile(f, 'utf8')); d.offers = decodeOffers(d.offers); return { f, d }; }));
const towns = await townTable();

// Typical price per catalog product over all chains.
const byProd = new Map();
for (const { d } of sets) for (const [, p, price] of d.offers) (byProd.get(d.products[p][0]) ?? byProd.set(d.products[p][0], []).get(d.products[p][0])).push(price);
const typical = new Map();
for (const [id, ps] of byProd) if (ps.length >= 5) typical.set(id, ps.sort((a, b) => a - b)[ps.length >> 1]);

for (const { f, d } of sets) {
  const badStore = new Set(d.stores.map((s, i) => (misplaced(towns, s[1], s[3], s[4], d.chain) ? i : -1)).filter((i) => i >= 0));
  let dropPrice = 0;
  const keep = d.offers.filter(([s, p, price]) => {
    if (badStore.has(s)) return false;
    const t = typical.get(d.products[p][0]);
    if (price > 400 || (t && (price < t * 0.4 || price > t * 3))) { dropPrice++; return false; }
    return true;
  });
  // Rebuild without the dropped stores and products so nothing unused is shipped.
  const sMap = new Map(), pMap = new Map(), stores = [], products = [];
  const offers = keep.map(([s, p, price, dt, pr]) => {
    if (!sMap.has(s)) { sMap.set(s, stores.length); stores.push(d.stores[s]); }
    if (!pMap.has(p)) { pMap.set(p, products.length); products.push(d.products[p]); }
    return [sMap.get(s), pMap.get(p), price, dt, pr];
  });
  console.log(`${d.chain}: ${d.offers.length} -> ${offers.length} prices (${badStore.size} misplaced stores, ${dropPrice} odd prices), ${products.length} products`);
  await writeFile(f, JSON.stringify(label({ ...d, stores, products, offers: encodeOffers(offers) })));
}
