// Name-only catalog of everyday products the price monitor does not hold (tampons, toiletries, pet food...), with
// NO prices. Built from the Romanian entries of Open Beauty Facts, Open Products Facts and Open Pet Food Facts
// (open data, ODbL 1.0; names, brands, pack sizes and barcodes only, no photos).
// Usage: node scripts/build-extra-catalog.mjs <out.json>
import { writeFile } from 'node:fs/promises';

const SOURCES = [
  { host: 'world.openbeautyfacts.org', group: 'Igienă și cosmetice' },
  { host: 'world.openproductsfacts.org', group: 'Casă și curățenie', only: /clean|detergent|soap|paper|bag|sponge|battery|bulb|candle|towel|wipe|tissue|diaper|nappy|tampon|toilet|dishwash|laundry/i },
  { host: 'world.openpetfoodfacts.org', group: 'Animale' },
];
const get = async (url) => { for (let i = 0; i < 4; i++) { try { const r = await fetch(url, { headers: { 'User-Agent': 'gatimarescu-catalog (open data import)' } }); if (r.ok) return r.json(); } catch {} await new Promise((r) => setTimeout(r, 2000 * (i + 1))); } return null; };
const clean = (s) => (s ?? '').replace(/\s+/g, ' ').trim();

const items = [];
const seen = new Set();
for (const s of SOURCES) {
  for (let page = 1; page <= 30; page++) {
    const j = await get(`https://${s.host}/api/v2/search?countries_tags_en=romania&page_size=100&page=${page}&fields=code,product_name,brands,quantity,categories_tags`);
    if (!j?.products?.length) break;
    for (const p of j.products) {
      const name = clean(p.product_name);
      if (name.length < 3 || /^(test|todo|produs)\b/i.test(name)) continue;
      const cats = (p.categories_tags ?? []).join(' ');
      if (s.only && !s.only.test(`${name} ${cats}`)) continue;
      const brand = clean(p.brands).split(',')[0].trim();
      const key = `${name.toLowerCase()}|${brand.toLowerCase()}|${clean(p.quantity).toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push([name, brand, s.group, clean(p.quantity), p.code ?? '']);
    }
    await new Promise((r) => setTimeout(r, 800));
  }
}
const out = {
  v: 1, generatedAt: new Date().toISOString(),
  license: 'Open Database License (ODbL) 1.0, https://opendatacommons.org/licenses/odbl/1-0/. Contents: Open Beauty Facts, Open Products Facts and Open Pet Food Facts contributors, openbeautyfacts.org, openproductsfacts.org, openpetfoodfacts.org. Names, brands, pack sizes and barcodes only. This file has no prices. Any adapted version of it must be shared under the same licence.',
  note: 'items: [name, brand, group, quantity, barcode] from the open databases.',
  items,
};
await writeFile(process.argv[2] ?? 'extras.json', JSON.stringify(out));
console.log(`${items.length} open-data items`);
