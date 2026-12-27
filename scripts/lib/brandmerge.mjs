// Combines brand files of the same chain: the stores of the new parts replace the same stores in the old file,
// every other old store stays. Used for a chain that is read in slices over several nights (Profi: too many small stores for one night).
import { decodeOffers, encodeOffers } from './brandfile.mjs';

export function mergeBrandFiles(old, parts) {
  const out = { v: 2, chain: parts[0].chain, generatedAt: new Date().toISOString(), source: parts[0].source, complete: parts.every((p) => p.complete) };
  const D = { groups: new Map(), brands: new Map(), names: new Map(), dates: new Map(), promos: new Map(), everyday: new Map(), stores: new Map(), products: new Map() };
  const L = { groups: [], brands: [], names: [], dates: [], promos: [], everyday: [], stores: [], products: [] };
  const code = (k, v) => { let i = D[k].get(v); if (i === undefined) { i = L[k].length; D[k].set(v, i); L[k].push(v); } return i; };
  const fresh = new Set(parts.flatMap((p) => p.stores.map((s) => s[0])));
  const storeRows = new Map(), flat = [], prodRow = new Map();
  const add = (d, skip) => {
    const sMap = d.stores.map((s) => {
      if (skip?.has(s[0])) return -1;
      if (!storeRows.has(s[0])) storeRows.set(s[0], s);
      return s[0];
    });
    const pMap = d.products.map((p) => {
      const k = p[0];
      if (!prodRow.has(k)) prodRow.set(k, [k, d.groups[p[1]], d.brands[p[2]], d.names[p[3]], p[4], p[5], p[6] >= 0 && d.everyday?.[p[6]] ? d.everyday[p[6]] : null]);
      return k;
    });
    for (const [s, p, price, dt, pr] of decodeOffers(d.offers)) {
      if (sMap[s] === -1) continue;
      flat.push([sMap[s], pMap[p], price, d.dates[dt], pr >= 0 ? d.promos[pr] : null]);
    }
  };
  if (old) add(old, fresh);
  for (const p of parts) add(p, null);
  const ids = [...storeRows.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const sIdx = new Map(ids.map((id, i) => [id, i]));
  const pIdx = new Map();
  const products = [];
  const rows = [], seen = new Map();
  for (const [sid, pk, price, dt, pr] of flat) {
    let pi = pIdx.get(pk);
    if (pi === undefined) {
      const r = prodRow.get(pk);
      pi = products.length; pIdx.set(pk, pi);
      products.push([pk, code('groups', r[1]), code('brands', r[2]), code('names', r[3]), r[4], r[5], r[6] ? code('everyday', r[6]) : -1]);
    }
    // A store near the edge of two slices is read by both: one price per store and product (the newer day, then the lower price).
    const k = sIdx.get(sid) * 4e6 + pi, at = seen.get(k), row = [sIdx.get(sid), pi, price, code('dates', dt), pr === null ? -1 : code('promos', pr)];
    if (at === undefined) { seen.set(k, rows.length); rows.push(row); }
    else if (dt > L.dates[rows[at][3]] || (dt === L.dates[rows[at][3]] && price < rows[at][2])) rows[at] = row;
  }
  Object.assign(out, { groups: L.groups, brands: L.brands, names: L.names, promos: L.promos, dates: L.dates, stores: ids.map((id) => storeRows.get(id)), products, everyday: L.everyday, offers: encodeOffers(rows) });
  return out;
}
