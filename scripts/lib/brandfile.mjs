// Offers of a brand file are stored grouped, because most chains charge the same price in nearly every store:
//   offers: [[productIdx, price, dateIdx, promoIdx(-1 none), runs]]   runs: [start, len, start, len, ...] over store indexes
// (one entry per product, price, day and promo; the stores that charge it are the runs).
export function encodeOffers(flat) {
  // flat: [[storeIdx, productIdx, price, dateIdx, promoIdx]]
  const groups = new Map();
  for (const [s, p, price, d, pr] of flat) {
    const k = `${p}|${price}|${d}|${pr}`;
    let g = groups.get(k);
    if (!g) groups.set(k, (g = { p, price, d, pr, s: [] }));
    g.s.push(s);
  }
  return [...groups.values()].sort((a, b) => a.p - b.p || a.price - b.price).map((g) => {
    const s = g.s.sort((a, b) => a - b), runs = [];
    for (let i = 0; i < s.length; ) {
      let j = i;
      while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
      runs.push(s[i], j - i + 1);
      i = j + 1;
    }
    return [g.p, g.price, g.d, g.pr, runs];
  });
}
export function decodeOffers(grouped) {
  const flat = [];
  for (const [p, price, d, pr, runs] of grouped) for (let i = 0; i < runs.length; i += 2) for (let k = 0; k < runs[i + 1]; k++) flat.push([runs[i] + k, p, price, d, pr]);
  return flat;
}
