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
await writeFile(join(siteDir, 'meta.json'), JSON.stringify(meta, null, 1) + '\n');
