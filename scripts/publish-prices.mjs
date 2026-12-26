// Combines the chain files of a daily run into the folder that is published (the `data` branch).
// A chain's old file is kept when its new one is missing, incomplete, or has far fewer stores than the
// old one, so a half-finished run never makes prices disappear. Writes meta.json with each file's date.
// Usage: node scripts/publish-prices.mjs <new-dir> <site-dir>
import { readFile, readdir, writeFile, copyFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const [newDir, siteDir] = process.argv.slice(2);
const CHAINS = ['lidl', 'kaufland', 'penny', 'carrefour', 'auchan', 'mega', 'profi'];
const read = async (f) => { try { return JSON.parse(await readFile(f, 'utf8')); } catch { return null; } };
await mkdir(siteDir, { recursive: true });
const meta = { updatedAt: new Date().toISOString(), chains: {} };
for (const c of CHAINS) {
  const fresh = await read(join(newDir, `offers-${c}.json`));
  const old = await read(join(siteDir, `offers-${c}.json`));
  const ok = fresh && fresh.complete && fresh.stores.length >= (old ? old.stores.length * 0.8 : 1);
  if (ok) {
    await copyFile(join(newDir, `offers-${c}.json`), join(siteDir, `offers-${c}.json`));
    console.log(`${c}: new file, ${fresh.stores.length} stores`);
  } else {
    console.warn(`${c}: ${fresh ? (fresh.complete ? 'far fewer stores' : 'incomplete') : 'missing'}, keeping ${old ? 'the old file' : 'nothing'}`);
  }
  const cur = ok ? fresh : old;
  if (cur) {
    const ds = cur.dates.slice().sort();
    meta.chains[c] = { generatedAt: cur.generatedAt, stores: cur.stores.length, from: ds[0], to: ds.at(-1) };
  }
}
// Brand files (brands-<chain>.json) are kept the same way. Listed in meta.brands, which older apps ignore.
meta.brands = {};
for (const c of CHAINS) {
  const fresh = await read(join(newDir, `brands-${c}.json`));
  const old = await read(join(siteDir, `brands-${c}.json`));
  const ok = fresh && fresh.complete && fresh.stores.length >= (old ? old.stores.length * 0.8 : 1);
  if (ok) await copyFile(join(newDir, `brands-${c}.json`), join(siteDir, `brands-${c}.json`));
  else console.warn(`${c} brands: ${fresh ? (fresh.complete ? 'far fewer stores' : 'incomplete') : 'missing'}, keeping ${old ? 'the old file' : 'nothing'}`);
  const cur = ok ? fresh : old;
  if (cur) {
    const ds = cur.dates.slice().sort();
    meta.brands[c] = { generatedAt: cur.generatedAt, stores: cur.stores.length, products: cur.products.length, from: ds[0], to: ds.at(-1) };
  }
}
// One search index over all chains' brand files: [id, nameIdx, brandIdx, groupIdx, size, unit, chainBits, everydayIdx(-1 none)] (bit i = CHAINS[i] reports it).
{
  const idxMap = new Map();
  const groups = [], brands = [], names = [], everyday = [], gI = new Map(), bI = new Map(), nI = new Map(), eI = new Map();
  const at = (m, l, v) => { let i = m.get(v); if (i === undefined) { i = l.length; m.set(v, i); l.push(v); } return i; };
  for (let ci = 0; ci < CHAINS.length; ci++) {
    const d = await read(join(siteDir, `brands-${CHAINS[ci]}.json`));
    if (!d) continue;
    const present = new Set(d.offers.map((o) => o[0]));
    d.products.forEach((p, i) => {
      if (!present.has(i)) return;
      const e = idxMap.get(p[0]);
      if (e) e[6] |= 1 << ci;
      else idxMap.set(p[0], [p[0], at(nI, names, d.names[p[3]]), at(bI, brands, d.brands[p[2]]), at(gI, groups, d.groups[p[1]]), p[4], p[5], 1 << ci, p[6] >= 0 && d.everyday?.[p[6]] ? at(eI, everyday, d.everyday[p[6]]) : -1]);
    });
  }
  const entries = [...idxMap.values()].sort((a, b) => a[2] - b[2] || a[1] - b[1]);
  await writeFile(join(siteDir, 'brands-index.json'), JSON.stringify({ v: 1, generatedAt: new Date().toISOString(), chains: CHAINS, groups, brands, names, everyday, products: entries }));
  meta.brandIndex = { products: entries.length, chains: CHAINS };
  console.log(`brands-index: ${entries.length} products`);
}
// Name-only catalog of kinds the price source does not hold (no prices), kept in the repository on main.
try { await copyFile('catalog/extras.json', join(siteDir, 'extras.json')); } catch { console.warn('no catalog/extras.json'); }
await writeFile(join(siteDir, 'meta.json'), JSON.stringify(meta, null, 1) + '\n');
