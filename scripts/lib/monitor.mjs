// Shared helpers for talking to Monitorul Prețurilor (monitorulpreturilor.info).
// Node needs scripts/certs/sectigo-dv-r36.pem (NODE_EXTRA_CA_CERTS): the server leaves out its intermediate certificate.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { RULES as BASE_RULES } from '../price-rules.mjs';
import { RULES_MORE } from '../price-rules-more.mjs';

export const RULES = { ...BASE_RULES, ...RULES_MORE };
// Categories that hold no food at all; `cats: 'auto'` rules look in all the others.
const NON_FOOD_CATS = new Set(['195', '194', '192', '188', '2', '127', '3', '14', '5', '111', '112', '108', '107', '109']);

export const BASE = 'https://monitorulpreturilor.info/pmonsvc/Retail';
export const NETWORKS = {
  AUCHAN: 'auchan', '5940475006709': 'carrefour', KAUFLAND: 'kaufland', '4055329000008': 'lidl',
  '5940475870003': 'mega', PENNY: 'penny', PROFI: 'profi',
};
export const NET_ID = Object.fromEntries(Object.entries(NETWORKS).map(([id, c]) => [c, id]));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/&amp;/g, '&').toLowerCase().replace(/\s+/g, ' ').trim();
export const tag = (xml, t) => { const m = xml.match(new RegExp(`<${t}>([^<]*)</${t}>`)); return m ? m[1].trim() : ''; };
export const blocks = (xml, t) => xml.match(new RegExp(`<${t}>[\\s\\S]*?</${t}>`, 'g')) ?? [];

export async function getText(url, tries = 5) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { Referer: 'https://monitorulpreturilor.info/' } });
      const t = await r.text();
      if (r.ok && !t.includes('too many clients')) return t;
      throw new Error(`${r.status} ${t.slice(0, 80)}`);
    } catch (e) {
      if (i === tries - 1) throw e;
      await sleep(2000 * 2 ** i);
    }
  }
}

// Optional on-disk cache (a directory URL); without it every call goes to the network.
export function makeFetcher(cacheDir) {
  return async function fetchText(name, url) {
    if (cacheDir) {
      try { return await readFile(new URL(name, cacheDir), 'utf8'); } catch {}
    }
    const t = await getText(url);
    if (cacheDir) { await mkdir(cacheDir, { recursive: true }); await writeFile(new URL(name, cacheDir), t); }
    return t;
  };
}

// "Cartofi albi 2.5Kg" -> 2500 g; "Lapte 3.5% 1L" -> 1000 ml; "Oua M 10 buc" -> 10 pcs; "6x100g" -> 600 g
export function parseSize(name, unit) {
  const n = norm(name).replace(/(\d),(\d)/g, '$1.$2');
  if (unit === 'pcs') {
    // "COD3" and "COD 3" are product codes, not counts; "8+2BUC" is 10; the count is the number before buc/bc/oua.
    const m0 = n.replace(/\bcod\.? ?\d+/g, ' ');
    const sum = m0.match(/(\d+)\s*\+\s*(\d+)\s*(?:buc|bc|oua|ou\b|pcs)/);
    if (sum) return { size: Number(sum[1]) + Number(sum[2]) };
    const all = [...m0.matchAll(/(\d+)\s*(?:buc|bc|oua|ou\b|pcs)/g)];
    if (all.length) return { size: Number(all[all.length - 1][1]) };
    const m = m0.match(/\bx\s*(\d+)\b/) ?? m0.match(/(\d+)\s*x\b/) ?? m0.match(/\b(6|10|12|15|20|30)\b/);
    return m ? { size: Number(m[1]) } : null;
  }
  // A unit may be glued to the next word ("400GPAN", "125GGYMBEA"), so it ends at a non-letter, or before two more letters.
  const multi = n.match(/(\d+)\s*x\s*(\d+(?:\.\d+)?)\s*(kg|grame|gr|g|ltr|litri|ml|l)(?=[^a-z]|$|[a-z]{2})/);
  const one = n.match(/(\d+(?:\.\d+)?)\s*(kg|grame|gr|g|ltr|litri|ml|l)(?=[^a-z]|$|[a-z]{2})/);
  const conv = (v, u) => (u === 'kg' || u === 'l' || u === 'ltr' || u === 'litri' ? v * 1000 : v);
  if (multi) return { size: Number(multi[1]) * conv(Number(multi[2]), multi[3]) };
  if (one) {
    const size = conv(Number(one[1]), one[2]);
    if (/\+\/-|\bvrac\b|\bla kg\b/.test(n) && size === 1000) return { size: 1000, loose: true };
    return { size };
  }
  if (/\+\/-|\bvrac\b|\bkg\b/.test(n)) return { size: 1000, loose: true };
  return null;
}

export function sharesWord(a, b) {
  const words = (s) => new Set(norm(s).split(/[^a-z]+/).filter((w) => w.length >= 4));
  const wa = words(a);
  for (const w of words(b)) if (wa.has(w)) return true;
  return false;
}

// Catalog products that match an ingredient rule: Map(productId -> ingredient ids).
export async function loadCandidates(fetchText) {
  const listXml = await fetchText('categories.xml', `${BASE}/GetProductCategoriesNetwork`);
  const allCats = blocks(listXml, 'CatalogProductCategory').map((b) => tag(b, 'Id')).filter((id) => id && !NON_FOOD_CATS.has(id));
  const cats = [...new Set([...Object.values(RULES).flatMap((r) => (r.cats === 'auto' ? allCats : r.cats))])];
  const catalog = new Map();
  for (const c of cats) {
    const xml = await fetchText(`cat-${c}.xml`, `${BASE}/GetCatalogProductsByNameNetwork?CSVcategids=${c}`);
    for (const b of blocks(xml, 'CatalogProduct')) {
      const id = tag(b, 'Id');
      if (id && !catalog.has(id)) catalog.set(id, { name: tag(b, 'Name'), cat: c });
    }
  }
  const wanted = new Map();
  for (const [ing, r] of Object.entries(RULES)) {
    for (const [id, p] of catalog) {
      if (r.cats !== 'auto' && !r.cats.includes(p.cat)) continue;
      const nm = norm(p.name);
      if (!r.inc.test(nm) || r.exc.test(nm)) continue;
      wanted.set(id, [...(wanted.get(id) ?? []), ing]);
    }
  }
  // Basic foods under the price-cap law (OUG) have their own catalog; some chains (Lidl) report fresh produce only there.
  const xml = await fetchText('cat-oug.xml', `${BASE}/GetCatalogProductsByNameNetworkOUG?`);
  for (const b of blocks(xml, 'CatalogProduct')) {
    const id = tag(b, 'Id');
    if (!id || wanted.has(id)) continue;
    const nm = norm(tag(b, 'Name'));
    const ings = Object.entries(RULES).filter(([, r]) => r.inc.test(nm) && !r.exc.test(nm)).map(([k]) => k);
    if (ings.length) wanted.set(id, ings);
  }
  return wanted;
}

// The product name we keep must itself look like the ingredient: the feed sometimes pairs a store's own
// label (a chocolate bar) with an unrelated catalog product (bread).
export function nameOk(ing, name) {
  const r = RULES[ing];
  const n = norm(name.replace(/&amp;/g, '&'));
  return r.inc.test(n) && !r.exc.test(n) && !(r.drop && r.drop.test(n));
}

// Turns one GetStoresForProductsByLatLon answer into price rows, exactly as reported (no medians).
export function parseRows(xml, wanted) {
  const rows = [];
  for (const st of blocks(xml, 'RetailStore')) {
    const head = st.split('<Products>')[0];
    const store = {
      id: tag(head, 'Id'), name: tag(head, 'Name'), address: tag(head, 'Addrstring'),
      lat: Number(tag(head, 'Lat')) || null, lon: Number(tag(head, 'Lon')) || null,
    };
    for (const p of blocks(st, 'Product')) {
      const chain = NETWORKS[tag(p, 'Networkid')];
      const price = Number(tag(p, 'Price'));
      const date = tag(p, 'Pricedate');
      if (!chain || !price || !date) continue;
      const cp = blocks(p, 'Catprod')[0] ?? '';
      const cpId = tag(cp, 'Id');
      const cpName = tag(cp, 'Name');
      const ownName = tag(p.replace(cp, ''), 'Name');
      const unitField = tag(p, 'Unit');
      for (const ing of wanted.get(cpId) ?? []) {
        const r = RULES[ing];
        if (r.exc.test(norm(ownName)) || r.exc.test(norm(cpName))) continue;
        if (r.drop && (r.drop.test(norm(ownName)) || r.drop.test(norm(cpName)))) continue;
        if (!r.inc.test(norm(ownName)) && !sharesWord(ownName, cpName)) continue;
        const sz = parseSize(cpName, r.unit) ?? parseSize(ownName, r.unit) ?? parseSize(unitField, r.unit)
          ?? (unitField === 'K' && r.unit === 'g' && !/\d|\bbuc(ata|ati)?\b|\/buc|legatura/i.test(`${cpName} ${ownName}`) ? { size: 1000, loose: true } : null);
        if (!sz || sz.size <= 0) continue;
        if (!nameOk(ing, cpName || ownName)) continue;
        if (RULES[ing].maxSize && sz.size > RULES[ing].maxSize) continue;
        rows.push({
          chain, ing, ...sz, price, promo: tag(p, 'Promo').replace(/\s+/g, ' ').trim(), name: cpName || ownName, catprodId: cpId,
          date: `${date.slice(6, 10)}-${date.slice(3, 5)}-${date.slice(0, 2)}`, store,
        });
      }
    }
  }
  return rows;
}

// Convenience formats (Carrefour Express, Mega Image Shop&Go) price differently from the full stores of the
// chain, so the app prefers a full store when one is near enough.
export const isConvenience = (storeName) => /^\s*(express\b|sg\b|shop ?& ?go)/i.test(storeName);

// Monitor store positions are sometimes wrong (a Lidl "Oradea 6" placed in Cluj). The store name usually starts
// with its town; when that town is a known one and the position is far from it, the position is not trusted.
let TOWNS = null;
export async function townTable() {
  if (TOWNS) return TOWNS;
  const { readFile } = await import('node:fs/promises');
  const d = JSON.parse(await readFile(process.env.STORES_JSON ?? new URL('../../src/data/stores.json', import.meta.url), 'utf8'));
  const ci = Object.fromEntries(d.columns.map((c, i) => [c, i]));
  const by = new Map();
  for (const r of d.stores) {
    const c = norm(r[ci.city] || '');
    if (c.length < 4) continue;
    (by.get(c) ?? by.set(c, []).get(c)).push([r[ci.lat], r[ci.lon]]);
  }
  TOWNS = new Map();
  for (const [c, pts] of by) {
    if (pts.length < 3) continue;
    const med = (xs) => xs.sort((a, b) => a - b)[xs.length >> 1];
    TOWNS.set(c, [med(pts.map((p) => p[0])), med(pts.map((p) => p[1]))]);
  }
  return TOWNS;
}
const kmBetween = (a, b) => {
  const p = Math.PI / 180;
  const x = Math.sin(((b[0] - a[0]) * p) / 2) ** 2 + Math.cos(a[0] * p) * Math.cos(b[0] * p) * Math.sin(((b[1] - a[1]) * p) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(x));
};
export function misplaced(towns, storeName, lat, lon, chain) {
  // Penny and Mega name their stores by street ("Calea Bucuresti"), so only the other chains are checked.
  if (chain === 'penny' || chain === 'mega') return false;
  storeName = norm(storeName).split(/[^a-z]+/).filter(Boolean).slice(0, 3).join(' ');
  const words = norm(storeName).split(/[^a-z]+/).filter((w) => w.length >= 4 && towns.has(w) && !['market', 'express', 'hiper', 'auchan', 'lidl', 'penny', 'profi', 'mega', 'kaufland'].includes(w));
  // "Targu Mures", "Alba Iulia": also try two-word towns.
  const toks = norm(storeName).split(/[^a-z]+/).filter(Boolean);
  for (let i = 0; i + 1 < toks.length; i++) if (towns.has(`${toks[i]} ${toks[i + 1]}`)) words.push(`${toks[i]} ${toks[i + 1]}`);
  if (!words.length) return false;
  return !words.some((w) => kmBetween(towns.get(w), [lat, lon]) <= 15);
}
