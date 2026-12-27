// Splits a chain's brand file by county (judete), so the app downloads only the county it needs.
// County borders: geoBoundaries (Romania ADM1, CC BY 4.0, https://www.geoboundaries.org), simplified, in catalog/ro-counties.geojson.
import { readFileSync } from 'node:fs';
import { decodeOffers, encodeOffers } from './brandfile.mjs';
import { mergeBrandFiles } from './brandmerge.mjs';

const SHOWN = { Arges: 'Argeș', 'Bistrita-Nasaud': 'Bistrița-Năsăud', Botosani: 'Botoșani', Braila: 'Brăila', Brasov: 'Brașov', Buzau: 'Buzău', Calarasi: 'Călărași', 'Caras-Severin': 'Caraș-Severin', Constanta: 'Constanța', Dambovita: 'Dâmbovița', Galati: 'Galați', Ialomita: 'Ialomița', Iasi: 'Iași', Maramures: 'Maramureș', Mehedinti: 'Mehedinți', Bucuresti: 'București', Mures: 'Mureș', Neamt: 'Neamț', Salaj: 'Sălaj', Timis: 'Timiș', Valcea: 'Vâlcea' };
export const slugOf = (name) => name.toLowerCase().replace(/[^a-z]+/g, '-');
const FILE = new URL('../../catalog/ro-counties.geojson', import.meta.url);
let COUNTIES = null;
const load = () => (COUNTIES ??= JSON.parse(readFileSync(FILE, 'utf8')).features.map((f) => ({
  name: f.properties.name, polys: f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates,
})));
const inRing = (x, y, ring) => {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
const inPoly = (x, y, poly) => inRing(x, y, poly[0]) && !poly.slice(1).some((h) => inRing(x, y, h));
// County of a point: inside its border, else (coast, simplified borders) the county whose border is nearest.
export function countyOf(lat, lon) {
  const cs = load();
  for (const c of cs) if (c.polys.some((p) => inPoly(lon, lat, p))) return c.name;
  let best = null, bd = Infinity;
  for (const c of cs) for (const p of c.polys) for (const [x, y] of p[0]) { const d = (x - lon) ** 2 + (y - lat) ** 2; if (d < bd) { bd = d; best = c.name; } }
  return best;
}

// -> { index: {v, chain, generatedAt, counties: [{slug, name, file, stores, products, bytes?}], stores: {storeId: slug}}, files: {slug: brandFile} }
export function splitByCounty(file) {
  const of = file.stores.map((s) => countyOf(s[3], s[4]));
  const flat = decodeOffers(file.offers);
  const files = {}, counties = [], stores = {};
  for (const name of [...new Set(of)].sort()) {
    const slug = slugOf(name), local = new Map();
    const rows = [];
    file.stores.forEach((s, i) => { if (of[i] === name) { local.set(i, rows.length); rows.push(s); stores[s[0]] = slug; } });
    const part = { ...file, stores: rows, offers: encodeOffers(flat.filter(([s]) => local.has(s)).map(([s, ...r]) => [local.get(s), ...r])) };
    const sub = mergeBrandFiles(null, [part]);
    sub.generatedAt = file.generatedAt; sub.county = { slug, name: SHOWN[name] ?? name };
    files[slug] = sub;
    counties.push({ slug, name: SHOWN[name] ?? name, file: `brands-${file.chain}/${slug}.json`, stores: rows.length, products: sub.products.length });
  }
  return { index: { v: 1, chain: file.chain, generatedAt: file.generatedAt, counties, stores }, files };
}
