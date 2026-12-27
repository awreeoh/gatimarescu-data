// Daily price refresh for ONE chain: every price each of its stores reported to Monitorul Prețurilor
// for the products in price-rules.mjs, as reported, with the date. No medians.
// Writes <OUT>/offers-<chain>.json (compact, see below).
//
// Env: CHAIN (auchan|carrefour|kaufland|lidl|mega|penny|profi, required)
//      OUT (default dist), MINUTES (time budget, default 300), PARALLEL (default 3)
//      DISCOVER=1  ask for ALL candidate products (not only the known ones) around a few
//                  anchors and refresh scripts/chain-products.json (the ids each chain reports).
// Run: NODE_EXTRA_CA_CERTS=scripts/certs/sectigo-dv-r36.pem CHAIN=lidl node scripts/refresh-prices.mjs
//
// Anchors: stores of the chain (src/data/stores.json) are grouped greedily into 4.5 km circles of at most
// 45 stores, because the API answers one 5 km circle and at most 50 stores per call.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { encodeOffers } from './lib/brandfile.mjs';
import { NET_ID, keyId, norm, productKey, getText, loadBrandCandidates, loadCandidates, makeFetcher, parseBrandRows, parseRows, sleep } from './lib/monitor.mjs';

const CHAIN = process.env.CHAIN;
if (!NET_ID[CHAIN]) throw new Error(`CHAIN must be one of ${Object.keys(NET_ID).join(', ')}`);
const OUT = new URL(`../${process.env.OUT ?? 'dist'}/`, import.meta.url);
const DISCOVER = process.env.DISCOVER === '1';
const MINUTES = Number(process.env.MINUTES ?? 300);
const PARALLEL = Number(process.env.PARALLEL ?? 3);
const BATCH = 200;
// Sparse chains (Profi) need far fewer calls with a wider circle: ANCHOR_M = circle that groups stores, BUFFER_M = search radius asked for.
const ANCHOR_M = Number(process.env.ANCHOR_M ?? 4500), BUFFER_M = Number(process.env.BUFFER_M ?? 5000);
// MODE=rules: only the ingredient file (offers-<chain>.json); MODE=brands: only the brand file (brands-<chain>.json); default: both.
// The two are separate runs so the ingredient prices are published first and the heavier brand run can finish later.
const MODE = process.env.MODE ?? 'all';
const RULES_ON = MODE !== 'brands', BRANDS_ON = MODE !== 'rules';
const KNOWN = new URL(MODE === 'brands' ? './brand-products.json' : './chain-products.json', import.meta.url);

const hav = (a, b) => {
  const p = Math.PI / 180;
  const x = Math.sin(((b[0] - a[0]) * p) / 2) ** 2 + Math.cos(a[0] * p) * Math.cos(b[0] * p) * Math.sin(((b[1] - a[1]) * p) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(x));
};
async function anchorsFor(chain) {
  const d = JSON.parse(await readFile(process.env.STORES_JSON ?? new URL('../src/data/stores.json', import.meta.url), 'utf8'));
  const ci = Object.fromEntries(d.columns.map((c, i) => [c, i]));
  const pts = d.stores.filter((r) => r[ci.chain] === chain).map((r) => [r[ci.lat], r[ci.lon]]);
  const left = new Set(pts.keys());
  const anchors = [];
  while (left.size) {
    const i = Math.min(...left);
    const near = [...left].map((j) => [hav(pts[i], pts[j]), j]).filter(([d2]) => d2 <= ANCHOR_M).sort((a, b) => a[0] - b[0]).slice(0, 45);
    for (const [, j] of near) left.delete(j);
    anchors.push({ lat: pts[i][0], lon: pts[i][1], n: near.length });
  }
  return anchors;
}

const wanted = await loadCandidates(makeFetcher(null));
let known = {};
try { known = JSON.parse(await readFile(KNOWN, 'utf8')); } catch {}
const brands = loadBrandCandidates();
const { brandOf } = await import('./brands.mjs');
let ids = MODE === 'rules' ? [...wanted.keys()] : MODE === 'brands' ? [...brands.keys()] : [...new Set([...wanted.keys(), ...brands.keys()])];
let anchors = await anchorsFor(CHAIN);
if (DISCOVER) {
  // The densest clusters only: enough to see every product the chain reports.
  anchors = anchors.sort((a, b) => b.n - a.n).slice(0, 4);
} else {
  // A chain read in slices ("1/4" = every 4th search circle, starting at the second): the other slices are read on other nights.
  const m = /^(\d+)\/(\d+)$/.exec(process.env.SLICE ?? '');
  if (m) anchors = anchors.filter((_, i) => i % Number(m[2]) === Number(m[1]));
}
if (DISCOVER) {
} else if (known[CHAIN]?.length) {
  const set = new Set(known[CHAIN]);
  ids = ids.filter((id) => set.has(id));
} else {
  console.warn(`no known products for ${CHAIN}: asking for all ${ids.length} candidates (slow). Run with DISCOVER=1 first.`);
}
console.log(`${CHAIN}: ${anchors.length} anchors × ${Math.ceil(ids.length / BATCH)} batches (${ids.length} products)`);

const jobs = [];
for (const a of anchors) for (let i = 0; i < ids.length; i += BATCH) jobs.push({ a, batch: ids.slice(i, i + BATCH) });
const deadline = Date.now() + MINUTES * 60_000;
// The app uses one price per store, ingredient and pack size (the lowest), so only that one is kept.
const best = new Map(); // store|ing|pack|loose -> cheapest row
// Brand products are kept dictionary-coded as they arrive (a chain has millions of store prices; plain row objects ran out of memory).
const flat = (v) => Buffer.from(v, 'utf8').toString('utf8'); // a copy that does not keep the whole answer text alive
const T = { g: new Map(), b: new Map(), n: new Map(), d: new Map(), s: new Map(), pr: new Map(), p: new Map() };
const L = { groups: [], brands: [], names: [], dates: [], promos: [], stores: [], products: [] };
const code = (m, list, v) => { let i = m.get(v); if (i === undefined) { i = list.length; m.set(v, i); list.push(flat(v)); } return i; };
const offerMap = new Map(); // storeIdx * 4e6 + productIdx -> [price, dateIdx, promoIdx]
const seenIds = new Set();
let done = 0, failed = 0;
async function worker() {
  while (jobs.length && Date.now() < deadline) {
    const { a, batch } = jobs.shift();
    const url = `https://monitorulpreturilor.info/pmonsvc/Retail/GetStoresForProductsByLatLon?lat=${a.lat}&lon=${a.lon}&buffer=${BUFFER_M}&csvprodids=${batch.join(',')}&csvnetworkids=${NET_ID[CHAIN]}&OrderBy=price`;
    try {
      const xml = await getText(url, 4);
      for (const r of RULES_ON ? parseRows(xml, wanted) : []) {
        if (r.chain !== CHAIN) continue;
        seenIds.add(r.catprodId);
        const k = `${r.store.id}|${r.ing}|${r.size}|${r.loose ? 1 : 0}`;
        const cur = best.get(k);
        if (!cur || r.price < cur.price || (r.price === cur.price && r.date > cur.date)) best.set(k, r);
      }
      for (const r of BRANDS_ON ? parseBrandRows(xml, brands, brandOf) : []) {
        if (r.chain !== CHAIN) continue;
        seenIds.add(r.id);
        if (DISCOVER || r.store.lat == null || r.store.lon == null) continue;
        const pkey = productKey(r.name, r.size, r.unit);
        let pi = T.p.get(pkey);
        if (pi === undefined) {
          pi = L.products.length; T.p.set(pkey, pi);
          L.products.push([keyId(pkey), code(T.g, L.groups, r.group), code(T.b, L.brands, r.brand), code(T.n, L.names, r.name), r.size, r.unit]);
        }
        let si = T.s.get(r.store.id);
        if (si === undefined) { si = L.stores.length; T.s.set(r.store.id, si); L.stores.push([flat(r.store.id), flat(r.store.name), flat(r.store.address), r.store.lat, r.store.lon]); }
        const k = si * 4e6 + pi, cur = offerMap.get(k);
        if (!cur || r.price < cur[0] || (r.price === cur[0] && r.date > L.dates[cur[1]])) {
          offerMap.set(k, [r.price, code(T.d, L.dates, r.date), r.promo ? code(T.pr, L.promos, r.promo) : -1]);
        }
      }
    } catch (e) {
      failed++;
      if (failed <= 5) console.warn(`  failed: ${e.message}`);
    }
    if (++done % 200 === 0) console.log(`  ${done} calls, ${best.size} prices, ${failed} failed, ${jobs.length} left`);
    await sleep(150);
  }
}
await Promise.all(Array.from({ length: PARALLEL }, worker));
const unfinished = jobs.length;
if (done === 0 || failed > done / 2) throw new Error(`too many failures: ${failed}/${done}`);

if (DISCOVER) {
  known[CHAIN] = [...seenIds].sort((x, y) => Number(x) - Number(y));
  await writeFile(KNOWN, JSON.stringify(known) + '\n');
  console.log(`known products for ${CHAIN}: ${known[CHAIN].length}`);
}

// Compact layout: every repeated text is stored once.
//   stores:   [[id, name, address, lat, lon], ...]   dates: ['2026-12-26', ...]
//   names:    [productName, ...]   promos: [promoText, ...]
//   products: { ingredient: [[pack, nameIdx, loose(0|1), promoIdx(-1 none)], ...] }
//   offers:   { ingredient: [[storeIdx, productIdx, price, dateIdx], ...] }
const idx = (m, l, v) => { let i = m.get(v); if (i === undefined) { i = l.length; m.set(v, i); l.push(v); } return i; };
const sI = new Map(), nI = new Map(), pI = new Map(), dI = new Map(), prI = new Map();
const stores = [], names = [], promos = [], dates = [];
const products = {}, offers = {};
for (const r of best.values()) {
  if (r.store.lat == null || r.store.lon == null) continue;
  const nameIdx = idx(nI, names, r.name);
  const promoIdx = r.promo ? idx(prI, promos, r.promo) : -1;
  const list = (products[r.ing] ??= []);
  const pk = `${r.ing}|${r.size}|${nameIdx}|${r.loose ? 1 : 0}|${promoIdx}`;
  let p = pI.get(pk);
  if (p === undefined) { p = list.length; list.push([r.size, nameIdx, r.loose ? 1 : 0, promoIdx]); pI.set(pk, p); }
  let s = sI.get(r.store.id);
  if (s === undefined) { s = stores.length; sI.set(r.store.id, s); stores.push([r.store.id, r.store.name, r.store.address, r.store.lat, r.store.lon]); }
  (offers[r.ing] ??= []).push([s, p, r.price, idx(dI, dates, r.date)]);
}
const out = {
  v: 3, chain: CHAIN, generatedAt: new Date().toISOString(),
  source: 'Monitorul Prețurilor (monitorulpreturilor.info), Consiliul Concurenței. Prices as reported by each store, not medians.',
  complete: unfinished === 0, stores, names, promos, dates, products, offers,
};
await mkdir(OUT, { recursive: true });
if (RULES_ON) await writeFile(new URL(`offers-${CHAIN}.json`, OUT), JSON.stringify(out));
const sd = [...dates].sort();
if (RULES_ON) console.log(`${CHAIN}: ${stores.length} stores, ${best.size} prices, dates ${sd[0]}..${sd.at(-1)}, ${unfinished ? `UNFINISHED (${unfinished} calls left)` : 'complete'}`);

// Brand products (a separate file, so apps that only know the ingredient files keep working).
//   v: 1, groups: [name], brands: [name], names: [productName], promos: [text], dates: [yyyy-mm-dd]
//   stores:   [[id, name, address, lat, lon], ...]
//   products: [[productId (same product = same id in every chain), groupIdx, brandIdx, nameIdx, size, unit(0 none, 1 g, 2 ml)], ...]
//   offers:   [[productIdx, price, dateIdx, promoIdx(-1 none), runs], ...]  runs = [start, len, start, len...] of store indexes
//             (grouped: most chains charge one price in nearly all stores; scripts/lib/brandfile.mjs decodes)
if (BRANDS_ON) {
  // Stores sorted by id, so the stores that share a price are neighbours and the runs stay short.
  const order = L.stores.map((_, i) => i).sort((a, b) => (L.stores[a][0] < L.stores[b][0] ? -1 : L.stores[a][0] > L.stores[b][0] ? 1 : 0));
  const newIdx = new Array(order.length);
  order.forEach((old, n) => { newIdx[old] = n; });
  const stores2 = order.map((i) => L.stores[i]);
  const offers2 = [];
  for (const [k, [price, d, pr]] of offerMap) offers2.push([newIdx[Math.floor(k / 4e6)], k % 4e6, price, d, pr]);
  const { groups, brands: brandNames, names: names2, promos: promos2, dates: dates2, products: products2 } = L;
  const outB = {
    v: 2, chain: CHAIN, generatedAt: new Date().toISOString(),
    source: 'Monitorul Prețurilor (monitorulpreturilor.info), Consiliul Concurenței. Prices as reported by each store, not medians. The brand is read from the product name.',
    complete: unfinished === 0, groups, brands: brandNames, names: names2, promos: promos2, dates: dates2, stores: stores2, products: products2, offers: encodeOffers(offers2),
  };
  await writeFile(new URL(`brands-${CHAIN}${process.env.SLICE ? `.part${process.env.SLICE.split('/')[0]}` : ''}.json`, OUT), JSON.stringify(outB));
  console.log(`${CHAIN} brands: ${products2.length} products, ${offers2.length} prices in ${stores2.length} stores`);
}
