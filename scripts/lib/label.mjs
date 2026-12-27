// Writes into a brand file which product of the app's everyday catalogue each of its products is:
// products[i][6] indexes `everyday` (-1 none). Uses the name, the brand and the shop's category.
import { makeMatcher } from './everyday-match.mjs';
const match = makeMatcher(new URL('../../catalog/everyday.json', import.meta.url));

export function label(d) {
  const everyday = [], at = new Map();
  for (const p of d.products) {
    const id = match(d.names[p[3]], d.brands[p[2]], d.groups[p[1]]);
    if (id && !at.has(id)) { at.set(id, everyday.length); everyday.push(id); }
    p[6] = id ? at.get(id) : -1;
  }
  d.everyday = everyday;
  return d;
}
