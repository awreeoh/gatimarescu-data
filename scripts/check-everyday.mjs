// Checks which everyday product real shop names are taken for. Run it after any change to lib/everyday-match.mjs.
// With a brands-index.json it also looks for sweets, drinks and other strangers among the basic products.
// Usage: node scripts/check-everyday.mjs [site/brands-index.json]
import { readFile } from 'node:fs/promises';
import { makeMatcher } from './lib/everyday-match.mjs';
const match = makeMatcher(new URL('../catalog/everyday.json', import.meta.url));

const EXAMPLES = `
dairy/Lapte < ZUZU LAPTE INTEGRAL 3.5%GR.1.8L | Zuzu | Lapte
dairy/Lapte < LA DORNA LAPTE UHT 3.5% 1L | Dorna | Lapte
dairy/Lapte < Lapte proaspat 1.5% Pilos | Pilos | Lapte
dairy/Lapte fără lactoză < LAPTE F.LACTOZA3.5% 1L LADORNA | Dorna | Lapte
dairy/Lapte vegetal < ALPRO BAUTURA DIN OVAZ ORIGINAL 1L | Alpro | Băuturi nealcoolice
dairy/Lapte bătut < SANA 3.6% 330G COVALACT | Covalact | Lactate
- < MILKA BAUT.LAPTE CIOC.ALUNE 2.3% 250ML | Milka | Lapte
- < LAPTE CU CACAO 500 M | Zuzu | Iaurturi
sweets/Ciocolată < POIANA CIOCOLATA CREMA LAPTE CAPSUNI 90G | Poiana | Ciocolată
sweets/Batoane < Kinder Batoane ciocolata | Kinder | Ciocolată
dairy/Unt < UNT 65% 200G NAPOLACT | Napolact | Lactate
pantry/Unt de arahide < UNT ARAHIDE CREMOS 340G NUTLIN | Nutline | Sosuri și produse tartinabile
dairy/Ouă < OUA M*10 COD 2 OVOGALINA | Ovogalina | Ouă
- < OU CIOCO ALUNE 45G M | M&M | Cofetărie și dulciuri
veg/Mere < MERE GALA 1.5KG FCC RO | Fcc | Mere
- < SANTAL ACE MERE&RODI | Santal | Lapte praf
bakery/Lipii < TORTILLA NATUR 200G LA FIESATA | Tortilla | Patiserie
deli/Salam < AGRICOLA SALAM DE SIBIU VRAC CU/IA | Salam de Sibiu | Mezeluri
alcohol/Bere < TUBORG 0.5L DZ | Tuborg | Bere
alcohol/Bere fără alcool < PERONI BERE NA 0.0%ALC 500ML | Peroni | Bere
alcohol/Vin alb < COTNARI TAM. ROM DMS DOC 11.8%0.75L SGR | Cotnari | Vin
drinks/Cola < PEPSI ZERO ZAHAR 2L | Pepsi | Băuturi nealcoolice
drinks/Energizant < RED BULL FARA ZAHAR DOZA 0.25L SGR | Red Bull | Băuturi nealcoolice
drinks/Suc carbogazos < FANTA PORTOCALE 2L SGR | Fanta | Băuturi nealcoolice
pantry/Zahăr < MARGARITAR ZAHAR CRISTAL 1KG | Mărgăritar | Zahăr
bakery/Pâine < MOPAN PAINE ALBA FELIATA 500G | Mopan | Pâine proaspătă
bakery/Pâine < MOPAN SUCEAVA SA  PAINE CU SECARA FELIATA  500 G | Mopan Sa Suceav | Pâine proaspătă
- < MENIU 2X HOT DOG CABANOS 130G +  PEPSI MAX 500ML | Pepsi | Mezeluri
- < GYERMELYI FUNDITE 8 OUA 250G | Gyermelyi | Ouă
- < LAVAZZA LAPTE GRANULAT SATRO 500G | Lavazza | Lapte
`.trim().split('\n').map((l) => { const [id, rest] = l.split(' < '); return [id === '-' ? null : id, ...rest.split(' | ')]; });

let wrong = 0;
for (const [id, name, brand, group] of EXAMPLES) {
  const got = match(name, brand, group);
  if (got !== id) { wrong++; console.error(`${name}: ${got}, expected ${id}`); }
}
console.log(`${EXAMPLES.length - wrong} of ${EXAMPLES.length} examples right`);

// Words that never belong in the name of these products.
const STRANGERS = [
  [/^dairy\/(Lapte|Lapte fără lactoză|Unt|Ouă|Smântână|Chefir|Cașcaval|Telemea)$/, /\b(cioc\w*|bisc\w*|praji\w*|inghet\w*|napolit\w*|croiss\w*|cereale|chips|baton\w*|desert|cozonac|bere|vin)\b/, /vin chit/],
  [/^veg\//, /\b(suc|nectar|cioc\w*|iaurt|ceai|gem|sirop|bere|energ\w*|jeleu\w*|guma)\b/],
  [/^pantry\/(Zahăr|Făină|Sare|Orez|Ulei|Miere)$/, /\b(iaurt|bere|pepsi|cola|fanta|chips|bisc\w*|napolit\w*|inghet\w*)\b/],
  [/^meat\//, /\b(vin|chips|pate|salata|pizza|supa)\b/],
];
const file = process.argv[2];
if (file) {
  const x = JSON.parse(await readFile(file, 'utf8'));
  let odd = 0, named = 0;
  for (const p of x.products) {
    const id = p[7] >= 0 ? x.everyday[p[7]] : null;
    if (!id) continue;
    named++;
    const n = x.names[p[1]].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (STRANGERS.some(([k, re, but]) => k.test(id) && re.test(n) && !but?.test(n))) { odd++; console.error(`${id}: ${x.names[p[1]]}`); }
  }
  console.log(`${x.products.length} products, ${named} with an everyday product, ${odd} look out of place`);
  if (odd > 15) wrong++;
}
process.exit(wrong ? 1 : 0);
