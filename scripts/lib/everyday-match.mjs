// Which everyday product of the app's catalogue (catalog/everyday.json) a shop product is, from its name.
// Every word of the everyday name must start a word of the product name (or one of the extra words must), and
// words after "cu", "aroma", "gust"... only flavour the product ("ciocolată cu lapte" is not milk).
import { readFileSync } from 'node:fs';
const plain = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// A word of the name matches itself or a form that differs by at most two letters at the end (rosii/rosie, lamai/lamaie, ou/oua).
const same = (w, t) => w === t || (t.length >= 4 && w.startsWith(t.slice(0, -1)) && w.length <= t.length + 1);
export function makeMatcher(path) {
  const list = JSON.parse(readFileSync(path, 'utf8')).map((e) => ({
    id: e.id,
    toks: plain(e.name).split(/[^a-z0-9]+/).filter(Boolean),
    alts: e.words.split(/[^a-z0-9]+/).filter((w) => w.length >= 4),
  }));
  const STOP = new Set(['cu', 'aroma', 'gust', 'umplut', 'umplutura', 'sos', 'pentru', 'cu', 'si', 'din', 'fara']);
  return (name) => {
    const words = plain(name).split(/[^a-z0-9]+/).filter(Boolean);
    const upto = words.findIndex((w) => STOP.has(w));
    const head = upto > 0 ? words.slice(0, upto) : words;
    const has = (t) => head.some((w) => same(w, t));
    const food4pets = /^(hrana|mancare|recompense)\b/.test(plain(name));
    let best = null, bestScore = 0;
    for (const e of list) {
      const all = e.toks.length > 0 && e.toks.every(has);
      const alt = !all && e.alts.some((a) => head.includes(a));
      if (!all && !alt) continue;
      if (food4pets && !e.id.startsWith('pets/')) continue;
      const score = (all ? 10 + e.toks.length * 3 : 5) + (e.toks.length ? e.toks.join('').length / 100 : 0);
      if (score > bestScore) { best = e.id; bestScore = score; }
    }
    return best;
  };
}
