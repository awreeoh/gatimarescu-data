// Writes into meta.json a mark for each file of recipes/ that changes when the file does. The app asks for
// meta.json alone each time it is opened and downloads only the files whose mark is new to it.
// Usage: node scripts/list-files.mjs <site-dir>
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const site = process.argv[2];
const file = join(site, 'meta.json');
const meta = await readFile(file, 'utf8').then(JSON.parse, () => ({ chains: {} }));
meta.files = {};
for (const f of (await readdir(join(site, 'recipes')).catch(() => [])).filter((f) => f.endsWith('.json')).sort()) {
  meta.files[`recipes/${f}`] = createHash('sha256').update(await readFile(join(site, 'recipes', f))).digest('hex').slice(0, 16);
}
await writeFile(file, JSON.stringify(meta, null, 1) + '\n');
