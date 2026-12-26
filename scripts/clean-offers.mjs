// Re-checks offers-<chain>.json files against the current rules and drops what does not pass.
// Give it all the chain files of a run at once: the price checks compare chains.
//
// Per file:
//   - products whose name does not match their ingredient rule (canned meat as beef, a chocolate bar as bread);
//   - "loose kilo" packs that are really sized packs ("TAITEI 400GPAN") or have no readable size, or are sold
//     by the piece or bunch; at Auchan (names cut at ~20 characters) loose needs kg, vrac or +/- in the name;
//   - packs larger than the rule's maxSize (a stock cube pack read as 18 kg);
//   - stores whose position contradicts the town in their name.
// Across files (typical prices only decide what to drop; they are never shown):
//   - a price below 20% of the typical price per unit of the ingredient's sized packs over all chains,
//     unless the same product costs the same at 25 or more stores (genuinely cheap), or it is loose produce;
//   - a price below 40% of the same product's usual price (the median over its stores, at least 5 stores);
//   - a sized pack above 10 times the typical price per unit (a price per kilo on a small pack).
// Usage: node scripts/clean-offers.mjs <file>...
import { readFile, writeFile } from 'node:fs/promises';
import { RULES, misplaced, nameOk, norm, parseSize, townTable } from './lib/monitor.mjs';

const towns = await townTable();
const LOOSE = /\+\/-|\bvrac\b|\bkg\b|\bla kg\b|\/kg/;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[s.length >> 1]; };
const docs = [];

// ---- per file
for (const f of process.argv.slice(2)) {
  const d = JSON.parse(await readFile(f, 'utf8'));
  const badStore = new Set(d.stores.map((s, i) => (misplaced(towns, s[1], s[3], s[4], d.chain) ? i : -1)).filter((i) => i >= 0));
  const stat = { cheap: 0, dear: 0, names: 0, loose: 0, size: 0, stores: badStore.size, total: 0 };
  for (const ing of Object.keys(d.offers)) {
    const r = RULES[ing];
    const keepProduct = d.products[ing].map((p) => {
      const name = d.names[p[1]];
      if (!r || !nameOk(ing, name)) { stat.names++; return false; }
      // Sold by the piece or bunch, not by weight: no real size.
      if (p[2] === 1 && /\bbuc(ata|ati)?\b|\/buc|legatura/.test(norm(name))) { stat.loose++; return false; }
      if (p[2] === 1 && !LOOSE.test(norm(name))) {
        // Read the size first: "TAITEI DIN OREZ 400GPANTAI" is a 400 g pack, not a loose kilo.
        const sz = /\d/.test(name) ? parseSize(name, r.unit) : null;
        if (sz && !sz.loose) { p[0] = sz.size; p[2] = 0; }
        // Names with a digit but no size, and every Auchan name (cut at ~20 characters), have no real size.
        else if (/\d/.test(name) || d.chain === 'auchan') { stat.loose++; return false; }
      }
      // Pieces (eggs): read the count again; "COD3 ... 20BUC" is 20, not 3. A name with a product code and no
      // readable count has no real size.
      if (r.unit === 'pcs') {
        const sz = parseSize(name, 'pcs');
        if (sz) p[0] = sz.size;
        else if (/\bcod\.? ?\d/i.test(name)) { stat.size++; return false; }
      }
      if (r.maxSize && p[0] > r.maxSize) { stat.size++; return false; }
      return true;
    });
    stat.total += d.offers[ing].length;
    d.offers[ing] = d.offers[ing].filter((o) => keepProduct[o[1]] && !badStore.has(o[0]));
  }
  docs.push({ f, d, stat });
}

// ---- across files
const typical = {}; // ingredient -> median price per unit of sized packs, all chains
for (const ing of new Set(docs.flatMap(({ d }) => Object.keys(d.offers)))) {
  const u = docs.flatMap(({ d }) => (d.offers[ing] ?? []).filter((o) => d.products[ing][o[1]][2] === 0).map((o) => o[2] / d.products[ing][o[1]][0]));
  if (u.length >= 20) typical[ing] = median(u);
}
for (const { d, stat } of docs) {
  for (const ing of Object.keys(d.offers)) {
    // How the same product is priced at its stores: name + pack -> prices.
    const byProduct = new Map();
    for (const o of d.offers[ing]) {
      const p = d.products[ing][o[1]];
      const k = `${d.names[p[1]]}|${p[0]}|${p[2]}`;
      (byProduct.get(k) ?? byProduct.set(k, []).get(k)).push(o[2]);
    }
    const usual = new Map([...byProduct].map(([k, v]) => [k, { n: v.length, med: median(v) }]));
    const before = d.offers[ing].length;
    d.offers[ing] = d.offers[ing].filter((o) => {
      const p = d.products[ing][o[1]];
      const u = usual.get(`${d.names[p[1]]}|${p[0]}|${p[2]}`);
      const unit = o[2] / p[0];
      const t = typical[ing];
      if (t && p[2] === 0 && unit < 0.2 * t && !(u.n >= 25 && o[2] >= 0.9 * u.med)) { stat.cheap++; return false; }
      if (t && p[2] === 0 && unit > 10 * t) { stat.dear++; return false; }
      if (t && p[2] === 0 && p[0] <= 300 && o[2] > 40 && unit > 4 * t) { stat.dear++; return false; } // 165 g of fish for 69.90 is a price per kilo
      if (u.n >= 5 && o[2] < 0.4 * u.med) { stat.cheap++; return false; }
      return true;
    });
    void before;
  }
}

// ---- tidy and write
for (const { f, d, stat } of docs) {
  for (const ing of Object.keys(d.offers)) {
    // Keep only the products that still have an offer, renumbering them.
    const used = [...new Set(d.offers[ing].map((o) => o[1]))].sort((a, b) => a - b);
    const renum = new Map(used.map((old, i) => [old, i]));
    d.products[ing] = used.map((old) => d.products[ing][old]);
    for (const o of d.offers[ing]) o[1] = renum.get(o[1]);
    if (!d.offers[ing].length) { delete d.offers[ing]; delete d.products[ing]; }
  }
  // Drop stores that have no offer left, renumbering the rest.
  const usedStores = new Set(Object.values(d.offers).flatMap((l) => l.map((o) => o[0])));
  const storeNo = new Map();
  d.stores = d.stores.filter((s, i) => (usedStores.has(i) ? (storeNo.set(i, storeNo.size), true) : false));
  for (const l of Object.values(d.offers)) for (const o of l) o[0] = storeNo.get(o[0]);
  await writeFile(f, JSON.stringify(d));
  console.log(`${f}: ${stat.total} prices; dropped by name ${stat.names}, loose ${stat.loose}, size ${stat.size}; too cheap ${stat.cheap}, too dear ${stat.dear}; ${stat.stores} misplaced stores; ${d.stores.length} stores left`);
}
