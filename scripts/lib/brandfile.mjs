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
    const s = [...new Set(g.s)].sort((a, b) => a - b), runs = []; // a store can report the same price twice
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

// Puts stores that charge the same prices next to each other, so that the runs get long and the file small.
// Profi's 1,600 stores by id: 27 MB of runs; in this order: 8 MB. Readers go by the index, so any order is right.
// (Nearest neighbour over the number of offers two stores don't share, then 2-opt; under 15 s for Profi.)
export function pack(d) {
  const S = d.stores.length, W = Math.ceil(d.offers.length / 32);
  const has = Array.from({ length: S }, () => new Uint32Array(W));
  d.offers.forEach(([, , , , runs], k) => { for (let i = 0; i < runs.length; i += 2) for (let n = 0; n < runs[i + 1]; n++) has[runs[i] + n][k >> 5] |= 1 << (k & 31); });
  const bits = (n) => { n -= (n >>> 1) & 0x55555555; n = (n & 0x33333333) + ((n >>> 2) & 0x33333333); return Math.imul((n + (n >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24; };
  const far = Array.from({ length: S }, () => new Int32Array(S));
  for (let a = 0; a < S; a++) for (let b = a + 1; b < S; b++) {
    let n = 0;
    for (let i = 0; i < W; i++) { const x = has[a][i] ^ has[b][i]; if (x) n += bits(x); }
    far[a][b] = far[b][a] = n;
  }
  const order = [], left = new Set(d.stores.keys());
  for (let cur = 0; cur !== undefined; ) {
    order.push(cur); left.delete(cur);
    let next; for (const s of left) if (next === undefined || far[cur][s] < far[cur][next]) next = s;
    cur = next;
  }
  const gap = (a, b) => (b === undefined ? 0 : far[a][b]);
  for (let round = 0, better = true; better && round < 15; round++) {
    better = false;
    for (let i = 0; i < S - 2; i++) for (let j = i + 2; j < S; j++) {
      if (gap(order[i], order[j]) + gap(order[i + 1], order[j + 1]) >= gap(order[i], order[i + 1]) + gap(order[j], order[j + 1])) continue;
      for (let l = i + 1, r = j; l < r; l++, r--) [order[l], order[r]] = [order[r], order[l]];
      better = true;
    }
  }
  const at = new Map(order.map((s, i) => [s, i]));
  return { ...d, stores: order.map((s) => d.stores[s]), offers: encodeOffers(decodeOffers(d.offers).map(([s, ...rest]) => [at.get(s), ...rest])) };
}
