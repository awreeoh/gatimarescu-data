// Reads the app's everyday catalogue (src/data/everyday.ts) into catalog/everyday.json: [{ id: 'dairy/Lapte', name, words, ingredient }].
// Run when the app's catalogue changes: node scripts/export-everyday.mjs src/data/everyday.ts catalog/everyday.json
import { readFile, writeFile } from 'node:fs/promises';
const plain = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const src = await readFile(process.argv[2], 'utf8');
const out = [];
for (const m of src.matchAll(/\{ id: '(\w+)', label: '[^']*', icon: '[^']*', products: `([\s\S]*?)` \}/g)) {
  for (const line of m[2].trim().split('\n')) {
    const x = /^(\S+) ([^=|]+?)(?:=(\w+))?(?: \| (.+))?$/.exec(line.trim());
    if (!x) continue;
    out.push({ id: `${m[1]}/${x[2]}`, name: x[2], ingredient: x[3] ?? null, words: plain(x[4] ?? '') });
  }
}
await writeFile(process.argv[3], JSON.stringify(out) + '\n');
console.log(`${out.length} everyday products`);
