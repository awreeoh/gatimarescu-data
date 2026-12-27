// Which everyday product of the app's catalogue (catalog/everyday.json) a shop product is, from its name, brand and
// the shop's own category. Someone who picks "Lapte" wants the brands of milk, not everything with milk in it.
//
// The word that says what a product IS comes first in a Romanian name, once the brand is out of the way:
// "MILKA CIOCO LAPTE ALPIN" is chocolate, "ZUZU LAPTE 3.5%" is milk. So every kind of thing has its head words,
// also the kinds the catalogue doesn't have (null), and the first head word in the name decides. What comes after
// "cu", "aroma", "pentru"... only describes the product. When in doubt the answer is null: a product that is
// missing from a list of brands can still be found by its name, a wrong one makes the whole list look wrong.
import { readFileSync } from 'node:fs';

const plain = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&[lg]t;/g, ' ');
const words = (s) => plain(s).replace(/^[a-z*?]{2,4}_ */, '').replace(/(\d)[.,](\d)/g, '$1_$2').replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2').replace(/[^a-z0-9_%]+/g, ' ').trim();

const STOP = /^(cu|aroma|ar|arom|gust|umplut\w*|umpl|ump|pentru|pt|fara|f|si|in|la|c|w|with)$/;
const OPENING = /^(cu|aroma|ar|arom|gust|fara)$/; // "FANTA AROMA LAMAIE", once Fanta is out
const FRESH = new Set(['Legume', 'Fructe', 'Mere', 'Pere', 'Struguri', 'Citrice', 'Roșii', 'Cartofi', 'Banane', 'Proaspete', 'Fructe - Altele (Fructe Cong, Fructe/Nuci)', 'Altele']);
const SWEET = new Set(['Ciocolată', 'Cofetărie și dulciuri', 'Patiserie', 'Snacksuri', 'Panificație', 'Cereale', 'Înghețată']);
const DRINK = new Set(['Sucuri', 'Băuturi nealcoolice', 'Racoritoare Si Sucuri', 'Ceai', 'Apă plată', 'Apă carbogazoasă']);

const FLAVOUR = /\b(cacao|cioc\w*|choco\w*|vanil\w*|caps\w*|banan\w*|fistic|caram\w*|cafea|caf|latte|capp\w*|biscuit\w*|frapp?e|mocha|coffee|zmeura|cocos)\b/;
const FRUIT = /\b(fruct\w*|fr|caps\w*|capsuni|piers\w*|pier|zmeur\w*|afin\w*|visin\w*|vis|cires\w*|cirese|cais\w*|mango|banan\w*|ananas|anan|kiwi|mar|mere|pere|para|lamaie|lam|lime|coacaz\w*|mure|prun\w*|rodie|struguri|portoc\w*|cocos|vanil\w*|cioc\w*|musli|muesli|cereale|cer|biscuit\w*|bisc|stracciatella|strac\w*|caram\w*|miere|nuci|alune|fistic|cafea|papaya|guava|pepene|merisoare|bile|granola|ovaz|cheesecake|padure|pad|goji|soc|dulce)\b/;
const VEGETAL = /\b(soia|soy|ovaz|oat|migd\w*|almond|cocos|coco|orez|rice|mazare|caju|alune|vegetal\w*|vegan\w*|veg|plante|alpro)\b/;

// Head words -> what it is. `yes` and `no` are tested on the whole name (without the brand), `on` gets everything.
const K = [];
const kind = (id, head, opt = {}) => K.push({ id, head: new RegExp(`^(?:${head})(?= |$)`), ...opt });
const nothing = (head, opt) => kind(null, head, opt);

// Milk, yogurt, cheese
const milk = 'lapte|lapt|lap|milk|lpt';
kind('baby/Lapte praf', milk + '|formula', { on: (x) => x.group === 'Lapte praf' && /\b(nan|aptamil|hipp|humana|milupa|milumil|nutrilon|novalac|topfer|holle|kendamil|similac|lactogen|bebe\w*|sugari|junior|0 6|6 12|\d luni|nestle)\b/.test(x.all) });
nothing(milk, { yes: /\b(nan|aptamil|hipp|humana|milupa|milumil|nutrilon|novalac|kendamil|condensat|cond|praf|pasare|corp|demach\w*|covasit|smantanit|serbet|colostru|bebe\w*|sugari|crestere)\b/ });
kind('dairy/Lapte bătut', `(?:${milk}) (?:batut|bat|acru)|sana|zara|buttermilk`);
kind('dairy/Lapte vegetal', `(?:${milk}|bautura|baut|bautu|drink) .*`, { yes: VEGETAL, on: (x) => !/\b(iaurt|desert|cafea|energ\w*|suc)\b/.test(x.t) && ['Lactate', 'Lapte', 'Băuturi nealcoolice', 'Semipreparate', 'Cereale', 'Alimente de bază', 'Iaurturi', 'Patiserie'].includes(x.group) && !/\b(aloe|nectar|carbo\w*|rac\w*)\b/.test(x.t) });
nothing(milk, { yes: FLAVOUR });
nothing(milk, { yes: /\bcafea\b|\bprot\w* (?:shake|drink)\b/ });
kind('dairy/Lapte fără lactoză', milk, { yes: /\b(?:fara|f|zero|0|0%) ?(?:lact\w*|l)\b|\blactose free\b|\bdelactoz\w*|\blactofree\b|\bfaralact\w*/ , on: (x) => !SWEET.has(x.group) });
kind('dairy/Lapte', milk, { on: (x) => !SWEET.has(x.group) && !['Vin', 'Bere', 'Mezeluri', 'Condimente', 'Vită', 'Porc', 'Carne proaspătă'].includes(x.group) && !x.sweets });
nothing(milk);
kind('dairy/Chefir', 'chefir\\w*|kefir\\w*');
kind('dairy/Iaurt grecesc', 'iaurt\\w* .*|iau .*|skyr', { yes: /\b(grec\w*|gre|greek|skyr)\b/, on: (x) => !FRUIT.test(x.t) });
kind('dairy/Iaurt cu fructe', 'iaurt\\w*|iau|iogurt|yogurt|yoghurt|skyr|yogolino|danonino', { on: (x) => FRUIT.test(x.t) && !/\b(capra|oaie|bivolita) (?:nat|natur|natural)\b/.test(x.t) && !SWEET.has(x.group) && x.group !== 'Lapte praf' });
kind('dairy/Iaurt', 'iaurt\\w*|iau|iogurt|yogurt|yoghurt', { on: (x) => !SWEET.has(x.group) && !VEGETAL.test(x.t) });
nothing('iaurt\\w*|iau|iogurt|yogurt|yoghurt|skyr|ayran|yogolino|danonino');
nothing('smantana dulce|smant dulce|smantana (?:pt|pentru|de|lichida|uht|gatit)|smant (?:pt|gatit|lichida)|frisca|spuma|mousse|montare|crema (?:pt|pentru) gatit');
kind('dairy/Smântână', 'smantan\\w*|smant|sman|smnt', { no: /\b(gatit|lichida|uht|vegetal\w*|veg|frisca|batut|spray|chips|ceapa)\b/, on: (x) => !SWEET.has(x.group) });
nothing('smantan\\w*|smant|sman');
nothing('unt (?:de |din |)(?:arah\\w*|alun\\w*|caju|migd\\w*|cacao|cocos|nuci|susan|fistic|shea|corp)', { no: /\barah/ });
kind('pantry/Unt de arahide', '(?:unt|crema) (?:de |din |crem |cremos |crunchy |)(?:arah\\w*|peanut\\w*)|peanut butter', { on: (x) => x.group !== 'Înghețată' });
kind('dairy/Unt', 'unt|butter', { no: /\b(cacao|carame\w*|popcorn|pastrav|creveti|alun\w*|arah\w*|migdal\w*)\b/, on: (x) => !SWEET.has(x.group) || /\b(80|82|83|65)%/.test(x.t) });
nothing('unt|butter');
kind('dairy/Margarină', 'margarin\\w*|grasime (?:tart\\w*|vegetala)|gras (?:vegetala|tart\\w*)|gr tart\\w*');
kind('dairy/Telemea', 'telemea\\w*|telem', { no: /\bvegan\w*/ });
kind('dairy/Feta', 'feta|branza (?:de |tip |)?feta|br feta');
nothing('mozzarella sticks|mozz sticks|cascaval (?:pane|panet|pan)|casc (?:pane|panet)|branza pane');
kind('dairy/Mozzarella', '(?:branza |br |)mozz\\w*|(?:branza |)mozarella', { no: /\b(pizza|salata|sandw\\w*|gnocchi)\b/ });
kind('dairy/Parmezan', '(?:branza |br |)(?:parmezan\\w*|parmigiano|parmesan|grana padano|grana)');
kind('dairy/Cremă de brânză', '(?:crema|crem) (?:de |)(?:branza|br|brinza)|cream cheese|branza cremoasa|br cremoasa|(?:branza|br) crema', { no: /\b(tort|prajitur\w*|topita)\b/ });
kind('dairy/Brânză topită', '(?:branza|br|triunghiuri|cubulete branza|crema) (?:\\w+ )?(?:topita|top|triunghiuri|triung)|branza felii|cubulete branza topita');
kind('dairy/Brânză de vaci', '(?:branza|br|brinza) (?:proaspata |granulata |slaba |)(?:de vaci|vaci|dulce|granulata|granule|cottage|proaspata de vac\\w*)|cottage|cottage cheese', { no: /\b(matur\w*|felii|cuburi|saramura|desert|telemea|cas\w*)\b/ });
kind('dairy/Cașcaval', 'cascaval\\w*|cascav|casc', { no: /\b(pane|panet|panko|vegan\w*|crackers)\b/, on: (x) => !SWEET.has(x.group) });
nothing('cascaval\\w*|casc|branza|br|brinza|branzica|cas|urda|ricotta|mascarpone|cheddar|gouda|edam|emmental\\w*|emment|brie|camembert|gorgonzola|halloumi|maasdam|burrata|manchego|pecorino|provolone|raclette|fondue');
kind('dairy/Budincă', 'budinc\\w*|bud', { on: (x) => !/\bpraf\b/.test(x.t) && ['Lactate', 'Iaurturi', 'Lapte', 'Cofetărie și dulciuri', 'Patiserie', 'Semipreparate', 'Alimente de bază'].includes(x.group) });
kind('dairy/Budincă', 'desert\\w* (?:lactat|budinc\\w*|din budinc\\w*)|orez (?:cu )?lapte');
kind('dairy/Ouă', 'oua|ou', { no: /\b(cioc\w*|surpri\w*|kinder|nuga\w*|nougat|vopsea|decor\w*|prepelita|zahar|praline|jucar\w*|plastic|marzipan|jeleu|gumate|guma|umpl\w*|crema)\b/, on: (x) => ['Ouă', 'Alimente de bază', 'Proaspete', 'Altele', 'Lactate', 'Brânzeturi'].includes(x.group) });
nothing('oua|ou|vopsea');

// Meat, fish, cold cuts
nothing('sal|salat[ae]|sld|salata (?!de (?:boeuf|vinete|icre))\\w+', { no: /^salata (?:verde|iceberg|romana|eisberg)|^salat[ae] (?:de |)(?:boeuf|vinete|icre)|^sal (?:de |)(?:boeuf|vinete|icre)/ });
kind('deli/Salată de boeuf', '(?:salata|sal) (?:de |)boeuf');
kind('deli/Salată de vinete', '(?:salata|sal) (?:de |)vinete');
kind('deli/Salată de icre', '(?:salata|sal) (?:de |)icre|icre (?:de )?(?:crap|stiuca|hering|cod)');
kind('deli/Pate', 'pate\\w*|pateu', { no: /\b(patee|pateuri|foietaj)\b/, on: (x) => !['Patiserie', 'Pateuri', 'Panificație'].includes(x.group) || /\b(ficat|porc|pui|gasca|rata)\b/.test(x.t) });
nothing('parizer pane|snitel\\w*|snit|chiftel\\w*|burger\\w*|kebab|doner|sarmal\\w*|sandwich\\w*|sandvis\\w*|sand');
kind('deli/Parizer', 'parizer\\w*|pariz');
kind('deli/Crenvurști', 'crenv\\w*|crenw\\w*|cremv\\w*|cremw\\w*|cren|hot ?dog', { no: /\b(chifl\w*|sos|paine|mustar)\b/, on: (x) => !SWEET.has(x.group) });
kind('deli/Prosciutto', 'prosciutto|jambon|jamon|serrano|prosc');
kind('deli/Kaizer', 'kaizer|kaiser|caizer', { on: (x) => /Mezeluri|Porc|Salamuri|Carne|Parizer|Semipreparate|Mâncare/.test(x.group) });
kind('deli/Bacon', 'bacon', { on: (x) => !SWEET.has(x.group) });
kind('deli/Salam', 'salam\\w*|sal (?:de |)(?:vara|sibiu|victoria|poiana|iarna|sasesc|italian|bucuresti|praga)|sib', { on: (x) => !SWEET.has(x.group), no: /\b(biscuiti|dulce)\b/ });
kind('deli/Șuncă', 'sunca\\w*|sunc', { on: (x) => !SWEET.has(x.group) });
kind('deli/Hummus', 'hummus\\w*|humus\\w*');
kind('deli/Tofu', 'tofu', { no: /\b(burger|crenv\w*|pate)\b/ });
kind('deli/Măsline', 'masl\\w*|olives', { no: /\b(ulei|pasta|pate|crema|tapenade)\b/ });
nothing('muschi\\w*|pastrama|cabanos\\w*|carnaciori afumati|chorizo|toba|lebar\\w*|slanin\\w*|costita afum\\w*|ciolan|sorici|jumari|rulada|sunculita|mortadella|pepperoni|ghiudem|babic|telea');
kind('meat/Mici', 'mici|mititei', { on: (x) => /Carne|Porc|Vită|Mezeluri|Semipreparate|Cârnați|congelat|Congelate|Pasăre|Mâncare/.test(x.group) });
kind('meat/Cârnați', 'carnat\\w*|carnaciori|carnac\\w*|carn (?:proasp\\w*|olt\\w*)');
kind('meat/Piept de pui', '(?:file |)piept\\w*|file (?:de |)(?:pui|piept)|pui piept', { yes: /\bpui\b/, no: /\b(afum\w*|pane\w*|snitel\w*|crispy|presat|sunca|salam|parizer|curcan|felii|fel|praga|crocant\w*|conserva|orez|sos|cuptor|rotisor|gatit|fiert|copt)\b/ });
kind('meat/Pulpe de pui', '(?:pui |)pulp[ae]\\w*|ciocan\\w*', { yes: /\bpui\b/, no: /\b(afum\w*|crispy|pane\w*|rotisor|cuptor|gatit\w*|curcan)\b/ });
kind('meat/Aripi de pui', '(?:pui |)arip\\w*', { no: /\b(afum\w*|crispy|pane\w*|curcan|rotisor|pampers|absorb\w*)\b/ });
kind('meat/Pui întreg', 'pui (?:intreg|grill|griller|intr|bio|ferma)', { no: /\b(afum\w*|rotisor)\b/ });
kind('meat/Ceafă de porc', 'ceafa', { no: /\b(afum\w*|presat\w*|cruda? uscat\w*)\b/ });
kind('meat/Cotlet de porc', 'cotlet\\w*', { no: /\b(afum\w*|miel|vita)\b/ });
kind('meat/Coaste de porc', 'coast[ea]\\w*|costit[ae]', { no: /\b(afum\w*|vita|miel)\b/ });
kind('meat/Carne tocată', '(?:carne |)tocat\\w*(?= .*\\b(?:porc|vita|pui|amestec|curcan)\\b)|carne toc\\w*|tocatura');
kind('meat/Carne de vită', '(?:carne |)(?:de |)vita|antricot\\w*|carne vita|vrabioara', { no: /\b(conserva|in suc|afum\w*|uscat\w*|burger\w*|gulas|supa|cub\w*|kebab|tocat\w*)\b/, on: (x) => /Vită|Carne/.test(x.group) });
kind('meat/Carne de curcan', '(?:piept |pulp[ae]\\w* |file |)(?:de |)curcan|(?:piept|pulpa|pulpe|file|aripi) (?:\\w+ )?curcan', { no: /\b(afum\w*|sunca|salam|parizer|presat|pate|felii|crenv\w*|praga)\b/, on: (x) => /Pasăre|Carne|Proaspete/.test(x.group) });
kind('meat/Creveți', 'crevet\\w*|crev', { no: /\b(chips|salata|sos|supa|noodles|tempura)\b/, on: (x) => !SWEET.has(x.group) });
kind('meat/Somon', '(?:file |medalioane |cotlet |)(?:de |)somon', { no: /\b(afum\w*|pate|crema|salata|sos|conserva|ulei|suc|pisic\w*|burger\w*|sushi|marinat)\b/ });
kind('pantry/Ton la conservă', 'ton|tuna|(?:file |bucati |)(?:de |)ton', { no: /\b(salata|pate|file proaspat|steak|afumat|congelat|pisic\w*|vitello|tonic\w*)\b/, on: (x) => /Conserve|Pește|mare|Condimente|Patiserie|Alimente de bază|Panificație|Semipreparate|Murături/.test(x.group) });
kind('pantry/Sardine', '(?:file |)(?:de |)sardin\\w*');
kind('frozen/Bastonașe de pește', '(?:bastonas\\w*|baston|crochete|fingers|batoane) (?:\\w+ )?(?:peste|cod|somon|merluciu)|fish fingers|fish sticks');
kind('frozen/Pește congelat', '(?:file |)(?:de |)(?:cod|merluciu|pangasius|hake|pollock|polock|alaska|biban|tilapia|salau|halibut)', { no: /\b(afum\w*|marinat|sos|pane\w*|salata|icre|ficat)\b/, on: (x) => /ongelat|Pește|mare/.test(x.group) });
kind('meat/Pește proaspăt', '(?:file |)(?:de |)(?:pastrav|crap|dorada|biban mare|lup de mare|salau)', { no: /\b(afum\w*|marinat|sos|pane\w*|icre|crema|pate|conserva|ulei|congelat|saramura)\b/, on: (x) => /Pește|mare|Proaspete/.test(x.group) });
nothing('peste|macrou|hering|scrumbie|ansoa\\w*|fructe de mare|surimi|midii|calamar\\w*|caracatita|sprot|anchois|file|icre|steak|friptura|carne|pui|rata|porc|curcan|vita|miel|ficat\\w*');

// Bread and pastry
nothing('crutoane|bruschet\\w*|painici|mix (?:de |)paine|faina (?:de |pt |pentru |)paine|premix\\w*');
kind('bakery/Pâine feliată', '(?:paine |)toast\\w*|paine (?:alba |integrala |)(?:toast|sandwich|sandvis|american\\w*)', { no: /\b(branza|topita|tortilla|prajita)\b/, on: (x) => /an|Pâine|Alimente/.test(x.group) && x.group !== 'Brânzeturi' });
kind('bakery/Pâine integrală', 'paine\\w*', { yes: /\b(integral\w*|int|graham)\b/, no: /\b(pesmet|toast)\b/ });
kind('bakery/Pâine', 'paine\\w*|franzel\\w*|ciabatta|pain', { no: /\b(pesmet|condim\w*|miez|baton|impletita|cozonac)\b/, on: (x) => !['Ciocolată', 'Snacksuri', 'Lapte praf'].includes(x.group) });
kind('bakery/Baghetă', 'baghet\\w*|baguett?e\\w*', { no: /\b(usturoi|pizza|sandwich)\b/ });
kind('bakery/Chifle de hot dog', '(?:chifl\\w*|paine|paini) (?:\\w+ )?hot ?dog\\w*');
kind('bakery/Chifle', 'chifl\\w*|kaiserk\\w*|hamburger buns|burger buns');
kind('bakery/Lipii', 'lipi[ei]\\w*|lipie|(?:tortilla|tortill?a) wrap\\w*|wrap\\w*|tortill?a\\w*|pita', { no: /\b(chips|chili|nacho\w*|sare|cheese|sabor|crisp\w*|snack|sandwich|pui)\b/, on: (x) => !['Snacksuri', 'Cofetărie și dulciuri', 'Mâncare gătită'].includes(x.group) });
kind('sweets/Croissante la pachet', 'croiss\\w*|crois|croas\\w*', { yes: /./, on: (x) => /\b(7 days|7days|chipicao|kitbis|dore|boromir|alka|fornetti|senadelice)\b/.test(x.all) || /\b(cacao|cioc\w*|vanil\w*|caise|crema|umpl\w*|ump|capsuni|visine)\b/.test(x.t) });
kind('bakery/Croissant', 'croiss\\w*|crois|croas\\w*');
kind('bakery/Covrigi', 'covrig\\w*(?= .*\\b(?:susan|mac|simplu|sare|buzau|proaspat|brasov)\\b)|covrig|covrigi', { no: /^covrigei\b/, on: (x) => !/^covrigei/.test(x.head) });
kind('sweets/Sticksuri', 'sticks\\w*|covrigei|saratele|saleuri|sarat|covr|grisin\\w*', { no: /\b(mozz\w*|pui|peste|nutella|cioc\w*|cacao|cartofi|susan caramel)\b/ });
kind('bakery/Cozonac', 'cozon\\w*|mini cozon\\w*');
kind('bakery/Tort', 'tort', { no: /\b(blat\w*|praf|mix|decor\w*|lumanar\w*|lapte|crema tort|inghet\w*)\b/, on: (x) => x.group !== 'Înghețată' && x.group !== 'Condimente' });
kind('frozen/Foi de plăcintă', 'foi (?:de |pt |pentru |)(?:placinta|plac)|foi placint\\w*');
kind('frozen/Aluat foietaj', 'aluat\\w* (?:de |)(?:foiet\\w*|foi)|foietaj\\w*|foitaj');
kind('bakery/Plăcintă', 'placint\\w*|plac');
nothing('foi|aluat\\w*|blat\\w*|prajitur\\w*|praj|miniprajitur\\w*|minipraj|briose?\\w*|briosa|chec\\w*|muffin\\w*|rulad\\w*|strudel\\w*|merdenel\\w*|gogo\\w*|clatit\\w*|cornulet\\w*|corn(?! flakes)|cornuri|pandispan|piscot\\w*|ecler\\w*|savarin\\w*|amandin\\w*|turta|cheesecake|brownie\\w*|tiramisu|donut\\w*|waffle\\w*|gofre|ornam\\w*|decor\\w*|pasca|colac|lava cake\\w*|tartlet\\w*|tarta\\w*|pateur\\w*|cookie\\w*|fursec\\w*|furs|specul\\w*|halva|rahat|nuga|serbet|marshmallow\\w*|bezele|acad\\w*|lollipop\\w*');

// Pantry
nothing('sos (?!de (?:soia|soi)|soia|picant|chil|rosii|sriracha|tabasco|iute|sweet|salsa)\\w+');
kind('pantry/Sos de soia', 'sos (?:de |)(?:soia|soi|soy)|soy sauce');
kind('pantry/Sos picant', 'sos (?:\\w+ )?(?:picant|chil\\w*|sriracha|tabasco|iute|sweet chil\\w*|sambal)|sriracha|tabasco|sambal', { no: /\b(paste|rosii|spaghet\w*)\b/ });
nothing('sos|sosuri|pesto|dressing|salsa|gulas|bolognese|ragu');
kind('pantry/Ketchup', 'ketchup\\w*|ketch|tomato ketchup');
kind('pantry/Muștar', 'mustar\\w*|must', { on: (x) => !['Vin'].includes(x.group), no: /\b(boabe|seminte|struguri|suc|macinat)\b/ });
kind('pantry/Maioneză', 'maionez\\w*|maion|mayo\\w*');
kind('pantry/Pastă de tomate', 'past[ae] (?:de |)(?:tomat\\w*|rosii|tom)|bulion|concentrat (?:de |)(?:tomat\\w*|rosii)');
kind('pantry/Suc de roșii', 'suc (?:de |)(?:rosii|tomat\\w*|rosi)|passat\\w*|pasat\\w*|pulpa (?:de |)(?:rosii|tomat\\w*)|(?:rosii|tomat\\w*) (?:pasat\\w*|pass\\w*|tocat\\w*|pulpa|decoj\\w*|cuburi|in suc|zdrob\\w*|cub\\w*)|polpa');
kind('pantry/Zacuscă', 'zacusc\\w*|zac');
kind('pantry/Castraveți murați', 'castrav\\w*|cornich?on\\w*|cornison\\w*', { on: (x) => ['Murături', 'Conserve', 'Condimente', 'Sosuri și produse tartinabile'].includes(x.group) || /\b(otet|murat\w*|saramura)\b/.test(x.t) });
kind('pantry/Porumb la conservă', '(?:boabe |)porumb\\w*(?: dulce| boabe| dlc)?', { on: (x) => ['Conserve', 'Murături', 'Condimente', 'Alimente de bază'].includes(x.group), no: /\b(expandat|faina|malai|fulgi|floricele|popcorn|amidon|gris|pufulet\w*|pop|baby|copt|stiulet\w*|congelat)\b/ });
kind('pantry/Mazăre la conservă', 'mazar\\w*', { on: (x) => ['Conserve', 'Murături', 'Condimente', 'Alimente de bază'].includes(x.group), no: /\b(uscat\w*|carnat\w*|pui|porc|mancare|congelat\w*|spart\w*)\b/ });
kind('frozen/Mazăre congelată', 'mazar\\w*', { on: (x) => ['Congelate', 'Legume', 'Semipreparate congelate'].includes(x.group) });
kind('pantry/Năut', 'naut', { no: /\b(faina|chips|paste|prajit|snack|curry|pufulet\w*)\b/ });
kind('pantry/Linte', 'linte', { no: /\b(paste|supa|chips|penne|fusilli|faina|crema|curry)\b/ });
kind('veg/Fasole verde', 'fasole (?:verde|vd|pastai|galbena)|fas verde', { on: (x) => FRESH.has(x.group) && !x.frozen });
nothing('fasole (?:verde|pastai|galbena|batuta|cu )|fas verde');
kind('pantry/Fasole la conservă', 'fasole\\w*|fas', { on: (x) => ['Conserve', 'Condimente', 'Murături'].includes(x.group), no: /\b(carnat\w*|ciolan|afumat\w*|costita|uscat\w*|carne|gatit\w*|mancare|supa)\b/ });
kind('pantry/Fasole uscată', 'fasole\\w*|fas', { on: (x) => ['Alimente de bază', 'Orez', 'Legume', 'Semipreparate'].includes(x.group), no: /\b(carnat\w*|ciolan|afumat\w*|costita|gatit\w*|conserva|carne|supa|salata|paste|sos|natural|rosie in|in)\b/ });
nothing('fasole\\w*|fas|mazar\\w*|orez (?:hawai\\w*|exped\\w*|expand\\w*|sufl\\w*|puf\\w*|chinez\\w*|instant)|rondel\\w*|rond|hrean|ajvar|capere|muratur\\w*|gogosari|ghiveci|tocan\\w*|varza murata|compot\\w*');
kind('pantry/Orez', 'orez\\w*|basmati|rice(?! up)', { no: /\b(bautura|taitei|noodles|ciocolata|expandat\w*|vafe|lapte|faina|paste|otet|chips|pui|peste|legume|cereale|bebe\w*|biscuiti|curry|sos|ciuperci|sarmale|gatit|snack|foi|hartie|snack|risotto cu|muller|caram\w*|visine|scortisoara|budinca)\b/, on: (x) => ['Orez', 'Alimente de bază', 'Semipreparate', 'Condimente', 'Paste', 'Cereale', 'Patiserie', 'Făină', 'Altele'].includes(x.group) });
kind('pantry/Tăiței', 'taitei\\w*|taietei|noodle\\w*|fidea\\w*|nudle\\w*|ramen', { no: /\b(supa)\b/ });
nothing('past[ae] (?:de |din |)(?:dint\\w*|ardei|usturoi|curry|masline|ansoa\\w*|susan|vanil\\w*|zahar|pe\\w*te|ciuperci|vegetal\\w*|miso|tahini|trufe|sush\\w*|migdale|fistic|alune|mas\\w*|hrean|branza|bibilica|icre|gulas|legume|peste)');
kind('pantry/Paste', 'paste|spag\\w*|macaro\\w*|penne|fusil\\w*|farfal\\w*|tagliat\\w*|rigaton\\w*|linguin\\w*|fettuc\\w*|conchig\\w*|orecch\\w*|spirale\\w*|melcisor\\w*|melci|capellin\\w*|bucatini|tortiglion\\w*|pappardel\\w*|cellentani|lasagn\\w*|foi (?:de |pt |)lasagn\\w*|cannelloni|scoici|stelute|trivelle|mezze|pipe|casarecce|gemelli|ditali\\w*|cavatap\\w*|girandole', { no: /\b(pui|somon|ciup\w*|gatit\w*|instant|sos|bolog\w*|carbonara|branza|fitness|cereale|cioc\w*|sunca|cacao|bebelus\w*|vegetala|peste|legume 2\d\d|congelat\w*|muschi|vita|mancare|parfum\w*)\b/, on: (x) => /Paste|Alimente de bază|Semipreparate$|Panificație|Patiserie|Condimente|Băuturi nealc|Făină|Orez|Altele|Conserve|Cereale/.test(x.group) });
nothing('past[ae]|spag\\w*|penne|tagliat\\w*|lasagn\\w*|gnocchi|tortel\\w*|raviol\\w*|cous ?cous|cuscus|bulgur|quinoa|hrisca|mei|couscous');
kind('pantry/Mălai', 'malai\\w*|mamalig\\w*', { no: /\b(gatit\w*|branza|pufuleti|sarmale)\b/ });
kind('pantry/Griș', 'gris', { no: /\b(lapte|budinca|bebe\w*|desert|luni)\b/, on: (x) => x.group !== 'Lapte praf' && x.group !== 'Lactate' });
kind('pantry/Pesmet', 'pesmet\\w*|panko', { no: /\b(biscuiti)\b/ });
kind('pantry/Făină', 'faina\\w*|fain', { no: /\b(oase|peste|in\b|psyllium|clatite|mix|gogosi)\b/ });
kind('pantry/Ulei de măsline', 'ulei\\w* (?:\\w+ ){0,4}(?:masl\\w*|mas|olive|oliva|extravir\\w*|ev|evo|virgin|extra virgin)|olio (?:\\w+ )?oliva|olive oil', { no: /\b(ton|sardine|floarea|cosmetic|corp)\b/ });
nothing('ulei\\w* (?:de |din |presat |)(?:cocos|susan|in|rapita|palmier|migdal\\w*|struguri|samburi|seminte de (?:dovleac|struguri|in)|avocado|nuca|dovleac|canepa|argan|ricin|trufe|esential\\w*|masaj|corp|par|chimen|porumb|alune|arahide|catina)');
kind('pantry/Ulei', 'ulei\\w*', { on: (x) => ['Ulei', 'Floarea soarelui', 'Alimente de bază', 'Condimente', 'Semipreparate', 'Băuturi nealcoolice', 'Patiserie', 'Unt', 'Sucuri', 'Panificație', 'Altele'].includes(x.group), no: /\b(motor|corp|par|cosmetic|masaj|trufe|ardei|chili|usturoi|busuioc)\b/ });
kind('pantry/Oțet', 'otet\\w*|aceto|(?:crema |)otet', { no: /\b(curat\w*|castraveti|ardei|crema)\b/ });
nothing('crema (?:de |)otet|glazura');
kind('pantry/Zahăr vanilat', 'zahar\\w* (?:\\w+ )?vanil\\w*|zah vanil\\w*|zahar bourbon');
kind('pantry/Zahăr', 'zahar\\w*|zah', { no: /\b(vata|gelif\w*|decor\w*|ars|scortisoara|gelatin\w*|inlocuitor|candel)\b/, on: (x) => !['Ciocolată', 'Snacksuri'].includes(x.group) });
kind('pantry/Sare', 'sare', { no: /\b(baie|lamaie|vase|masina|usturoi|trufe|picioare|dezghet\w*|condiment\w*|chili|ierburi|verdeturi|telina|legume|afumata cu)\b/, on: (x) => !SWEET.has(x.group) || /\b(mare|iod\w*|masa|grunjoasa|fina|himalaya|extrafina|bucatarie)\b/.test(x.t) });
kind('pantry/Piper', 'piper\\w*|(?:rasnita|rasn) piper', { no: /\b(ardei|sos|lamaie|cardamon)\b/ });
kind('pantry/Boia', '(?:ardei |)boia\\w*|paprika|paprica', { on: (x) => !SWEET.has(x.group) || x.group === 'Patiserie', no: /\b(chips|pane)\b/ });
kind('pantry/Condimente', 'condim\\w*|cond|mirod\\w*|amestec (?:de |)condim\\w*|ames condim\\w*|mix (?:de |)condim\\w*|oregano|cimbru|scortis\\w*|chimen|chimion|curry|curcuma|turmeric|nucsoar\\w*|cuisoare|coriandru|rozmarin|foi (?:de |)dafin|dafin|garam masala|ienibahar|anason|cardamom?n?|usturoi (?:granul\\w*|pudra|macinat|praf)|ceapa (?:granul\\w*|pudra|praf)|ghimbir (?:macinat|pudra|praf)|patrunjel (?:maruntit|uscat|frunze|tocat)|marar (?:uscat|maruntit|frunze)|busuioc (?:uscat|maruntit|frunze)|leustean (?:uscat|maruntit|frunze)|tarhon|maghiran|salvie|(?:rasnita|rasn) (?:condim\\w*|sare|chili|usturoi)|chili (?:macinat|fulgi)|fulgi (?:de |)chili|sofran|ierburi|vegeta|delikat', { no: /\b(ceai|tablete|capsule|sirop|vin fiert|zahar|cub\w*|sos|supa|crocant|crispy|pane|chips|ulei esential|bio cap)\b/, on: (x) => !['Ceai', 'Cafea și ceai', 'Sucuri', 'Snacksuri', 'Apă plată', 'Dezinfectanți'].includes(x.group) });
kind('pantry/Cuburi de supă', '(?:cub|cuburi|cubulete) (?:\\w+ )?(?:supa|gaina|pui|vita|legume|ciuperci|gulas|gust)|(?:supa|baza supa|concentrat) (?:cub|cuburi)', { on: (x) => !['Congelate', 'Pasăre', 'Pește'].includes(x.group) });
kind('pantry/Supă la plic', '(?:supa|ciorba|bors) .*', { on: (x) => /\b(knorr|maggi|vifon|dr oetker|podravka|cosmin|kotanyi|inka|plic|instant|cup)\b/.test(x.all) && !/\b(cub\w*|baza)\b/.test(x.t) });
nothing('sup[ae]\\w*|ciorb\\w*|bors\\w*|cub|cuburi|baza|amestec|ames|mix|pane|rasnita|rasn|esenta|supereses\\w*|superesenta|aroma\\w*|gelatina|colorant|marinad\\w*|pudra|praf (?:de |)(?:budinca|spuma|inghet\\w*|frisca|tort)');
kind('pantry/Miere', 'miere\\w*|mier', { no: /\b(energiz\w*|sos|corp|fagure|tahini)\b/, on: (x) => !['Bere', 'Ceai', 'Ciocolată'].includes(x.group) });
kind('pantry/Gem', 'gem|dulceat\\w*|dulc|magiun\\w*|marmelad\\w*|jam', { no: /\b(biscuiti|baton)\b/ });
kind('pantry/Drojdie', 'drojd\\w*|drojdie|maia uscat\\w*|maia');
kind('pantry/Praf de copt', 'praf (?:de |)copt|bicarbonat\\w*(?= .*\\b(?:alimentar|sodiu)\\b)|baking powder|praf copt');
kind('pantry/Fulgi de ovăz', '(?:fulgi|fulg|terci) (?:\\w+ )?(?:de |)(?:ovaz|ov)|ovaz (?:fulgi|boabe)|oatmeal|oats', { no: /\b(cioc\w*|baton|capsuni|mere|terci|cacao|fructe|musli|afine|zmeura)\b/, on: (x) => !['Lactate', 'Lapte'].includes(x.group) });
kind('pantry/Cereale', 'cereal\\w*|corn ?flakes|musli|muesli|muesl\\w*|granol\\w*|fulgi (?:\\w+ )?porumb|fulgi|pernute|perne|clusters|cheerios|chocapic|crunchy', { no: /\b(bato[an]\w*|bat|bebe\w*|luni|napolitane|biscuiti|iaurt baut|drojdie|cocos|sugari|cartofi|paine|chili|migdale)\b/, on: (x) => !['Lapte praf', 'Alimente și băuturi pentru bebeluși', 'Iaurturi', 'Lactate', 'Semipreparate congelate', 'Ciocolată', 'Condimente'].includes(x.group) && !/\b(hipp|milupa|gerber|humana)\b/.test(x.all) });
kind('baby/Cereale pentru bebeluși', 'cereal\\w*|gris|orez|7 cereale|8 cereale', { on: (x) => ['Lapte praf', 'Alimente și băuturi pentru bebeluși', 'Semipreparate congelate'].includes(x.group) && /\b(nestle|hipp|milupa|humana|holle|gerber)\b/.test(x.all) });
kind('baby/Piure la borcan', 'piur\\w*|pireu', { on: (x) => /\b(hipp|gerber|nestle|organix|ella|holle|k bio|lupilu|nutrino|bebe\w*|nutricia|milupa|\d ?l|luni)\b/.test(x.all) && x.group !== 'Legume' });
nothing('piur\\w*|pireu|fulgi|terci|tarate|germeni|seminte (?:de |)(?:chia|in|canepa|mac|susan|chimen\\w*|mustar)|chia|susan|psyllium|stevia|indulcit\\w*|zaharina|agar|amidon');

// Sweets and snacks
kind('sweets/Cremă de ciocolată', 'crem[ae] (?:de |tart\\w* |)(?:cioc\\w*|alune|cacao|cu cacao|al |tartin\\w*|desert)|crema cioc\\w*|nutella(?!.*(?:biscuit|inghet|b ready|go))|finetti|crema tart\\w*', { no: /\b(branza|fata|maini|biscuit\w*|sticks|arah\w*|supa|legume|ficat|lichior|ceapa|caps\w* oetk|praf|budinca)\b/, on: (x) => x.group !== 'Înghețată' && x.group !== 'Vin' });
nothing('crem[ae]\\w*|creme');
nothing('(?:mini |)(?:bat|bato[an]\\w*|bar) (?=.*\\b(?:susan|proteic|prot\\w*|protein|cereale|musli|mussli|fruct\\w*|raw|ovaz|granola|vegan)\\b)');
kind('sweets/Batoane', 'bato[an]\\w*|bat|snickers|twix|mars|bounty|kit kat|kitkat|knoppers|lion', { on: (x) => ['Ciocolată', 'Cofetărie și dulciuri', 'Snacksuri', 'Patiserie', 'Panificație', 'Cereale'].includes(x.group), no: /\b(inghet\w*|biscuiti)\b/ });
nothing('bato[an]\\w*|bat|bar');
kind('sweets/Napolitane', 'napolit\\w*|nap|napol\\w*|napo|vafe|vafa', { no: /\b(rosii|sos|cafea|capsule|pizza|orez)\b/, on: (x) => ['Cofetărie și dulciuri', 'Patiserie', 'Snacksuri', 'Panificație', 'Ciocolată', 'Semipreparate', 'Alimente de bază', 'Altele', 'Cereale'].includes(x.group) });
kind('baby/Biscuiți pentru bebeluși', 'biscui\\w*|bisc|biscu', { on: (x) => /\b(hipp|adoro|plasmo|k bio|gerber|bebe\w*|luni|milupa)\b/.test(x.all) });
kind('sweets/Biscuiți', 'biscui\\w*|bisc|biscu|digestiv\\w*|oreo|eugenia|crackers|cracker|petit beurre', { no: /\b(inghet\w*|caini|pisic\w*|unt de)\b/ });
kind('sweets/Jeleuri', 'jele\\w*|gumate|(?:bomboane|bomb|drops\\w*) (?:\\w+ )?(?:gum\\w*|jele\\w*)|gummi\\w*|ursuleti gum\\w*', { no: /\b(vitamin\w*|baie)\b/ });
kind('sweets/Gumă de mestecat', 'gum[ae]\\w*(?: (?:de |)mest\\w*)?|chewing gum|orbit|airwaves', { no: /\b(jele\w*|gumate|sters)\b/, on: (x) => ['Gumă de mestecat', 'Cofetărie și dulciuri', 'Sucuri', 'Altele', 'Ciocolată', 'Snacksuri'].includes(x.group) });
kind('sweets/Bomboane', 'bomb\\w*|bomboan\\w*|caramel\\w*|dropsuri|drops|praline?\\w*|trufe|tic tac|mentos|praln?', { no: /\b(bato[an]\w*|inghet\w*|sos|sirop|cafea|topping|ciuperci|ulei|tartuf\w*)\b/, on: (x) => ['Cofetărie și dulciuri', 'Ciocolată', 'Patiserie', 'Snacksuri', 'Panificație', 'Gumă de mestecat', 'Altele', 'Semipreparate', 'Lactate', 'Cafea', 'Iaurturi'].includes(x.group) });
nothing('ciocol\\w* (?:calda|cald|instant|de baut|lichida|macinata)|cioc calda|cioco calda|drajeu\\w*');
kind('sweets/Ciocolată', '(?:tablet[ae] |tabl |tab |mini |)(?:ciocol\\w*|cioco|cioc|cicolata|choco\\w*)|tablet[ae]|tabl|tab', { no: /\b(vitamin\w*|vitam|efervesc\w*|spalat|vase|izoton|calda|lapte cu|inghet\w*|biscuiti|gluco\w*|magnez\w*|dietetica|caini|calciu|fulgi|cereale)\b/, on: (x) => ['Ciocolată', 'Cofetărie și dulciuri', 'Patiserie', 'Snacksuri', 'Panificație', 'Vin', 'Altele', 'Lactate', 'Alimente și băuturi pentru bebeluși', 'Semipreparate', 'Alimente de bază', 'Cafea'].includes(x.group) });
nothing('ciocol\\w*|cioco|cioc|choco\\w*|figurin\\w*|fig|mos craciun|iepuras\\w*|calendar\\w*|felie');
kind('sweets/Nachos', 'nacho\\w*|tortilla chips|doritos|tortill?a (?:\\w+ ){0,2}(?:chips|chili|nacho\\w*|cheese|sare)', { no: /\b(sos|dip)\b/ });
kind('sweets/Popcorn', 'popcorn|pop ?corn|floricele|micropop|pop');
kind('sweets/Pufuleți', 'pufulet\\w*|puf|pufi|pufarine|pufarin\\w*');
kind('sweets/Chipsuri', 'chips\\w*|cartof\\w* chips|pringles|lays|prin', { no: /\b(banane|mere|linte|naut|legume|sfecla|kale|cocos|morcov\w*|sos|tortilla|ciocolata|varza)\b/ });
kind('sweets/Alune', 'alune|arah\\w*|alun', { no: /\b(bato[an]\w*|crema|unt|faina|ulei|susan caramel|biscuiti)\b/, on: (x) => !['Înghețată', 'Vin'].includes(x.group) });
kind('sweets/Migdale', 'migd\\w*', { no: /\b(faina|lapte|bautura|ulei|crema|unt)\b/, on: (x) => !['Lactate', 'Lapte', 'Băuturi nealcoolice'].includes(x.group) });
kind('sweets/Caju', 'caju\\w*|cashew\\w*', { no: /\b(bato[an]\w*|crema|unt)\b/, on: (x) => !['Lactate', 'Lapte'].includes(x.group) });
kind('sweets/Nuci', 'nuci|nuca|miez (?:de |)nuc\\w*|nuci pecan', { no: /\b(ulei|crema|macadamia caps|cocos|lichior|dulceata|sirop)\b/ });
kind('sweets/Stafide', 'stafid\\w*', {});
kind('sweets/Semințe', 'semin\\w*|sem|floarea soarelui|samburi', { no: /\b(rodie|gazon|plante|chimen|mustar|chia|in|canepa|susan|mac|schinduf|flori|psyllium|coriandru|papagal\w*|pasari|fenicul|negre)\b/, on: (x) => !['Congelate', 'Fructe', 'Condimente'].includes(x.group) });
kind('sweets/Fructe uscate', '(?:fructe|mix (?:de |)fructe|amestec (?:de |)fructe) (?:uscat\\w*|desh\\w*|confiat\\w*)|(?:mango|caise|prune|merisoare|ananas|banane|smochine|curmale|goji|mere|papaya|afine|capsuni|zmeura|kiwi|cirese|visine) (?:\\w+ )?(?:desh\\w*|uscat\\w*|confiat\\w*|liofil\\w*)|curmale|smochine|merisoare|goji');
nothing('fistic\\w*|snack\\w*|crispy|crocant\\w*|corn snack\\w*|bake rolls|bruschete|crips|crisps|expand\\w*');

// Drinks
kind('drinks/Ice tea', 'ice ?tea|ceai (?:rece|la gheata)|fuze ?tea|nestea|ceai .*(?=\\b(?:pet|\\d l|1_5|0_5|500 ml|330 ml)\\b)', { no: /\b(pliculete|plicuri|pudra)\b/, on: (x) => DRINK.has(x.group) || /\bice ?tea\b/.test(x.t) });
kind('drinks/Ceai', 'ceai\\w*|infuzi\\w*|infunzi\\w*|tea|rooibos', { no: /\b(biscuiti|bautura|baut|energiz\w*|set|cana|ml|l|boba)\b/, on: (x) => !['Ciocolată', 'Vin', 'Bere'].includes(x.group) });
nothing('capp?uc\\w*|(?:cafea |caf |)(?:3 ?in ?1|3 in1|2 in 1|3in 1)|cafea (?:\\w+ )?(?:3 in 1|2 in 1|frappe|latte|lapte|cicoare|verde)|ice coffee|frapp?e|latte|lattes|espresso macchiato|cafea rece|ness 3');
nothing('(?:cafea|caf|cafe|kaffe|caffe|coffee) .*', { yes: /\b(3 in 1|2 in 1|cicoare|cereale|\d+ ml|pahar|rece|ice|bautura|baut|lichior|baton|ciocolata|filtre|capp?uc\w*|latte|machiato|macchiato|frappe|freddo|frapp?e|praline|biscuiti)\b/ });
kind('drinks/Capsule de cafea', '(?:cafea |caf |cafe |)(?:capsul\\w*|caps|cap|pads|paduri)|cafis\\w*|tassimo|nespresso|dolce gusto|dlc gs', { yes: /./, on: (x) => /Cafea|Semip|Altele|Băuturi nealcoolice/.test(x.group) && !/\b(ceai|cacao|cioc\w*|nesquik|usturoi|vitamin\w*|chai|aparat|masina|suport)\b/.test(x.t) });
kind('drinks/Capsule de cafea', '(?:cafea|caf|cafe|kaffe|caffe|coffee|espresso|ristretto|lungo)', { yes: /\b(capsul\w*|caps|cap|pads|ndg|dg|dolce gusto|nespresso|nesp|tassimo|cafissimo|a modo mio|susta)\b/, on: (x) => /Cafea|Semip|Altele|Băuturi nealcoolice/.test(x.group) });
const coffee = '(?:cafea|caf|cafe|kaffe|caffe|coffee|espresso|expresso|ness|nescafe)';
kind('drinks/Cafea boabe', coffee + '|boabe', { yes: /\b(boabe|bob|boab|beans|bb)\b/, on: (x) => /Cafea|Semip|Altele|Alimente|Băuturi nealcoolice/.test(x.group), no: /\bcioc\w*\b/ });
kind('drinks/Cafea solubilă', coffee, { yes: /\b(solub\w*|sol|instant|inst|insta\w*|ness|liofiliz\w*|granul\w*)\b/, on: (x) => /Cafea|Semip|Altele|Alimente|Băuturi nealcoolice/.test(x.group) });
kind('drinks/Cafea măcinată', coffee, { yes: /\b(macinat\w*|macin|mac|macinata|prajita|praj|filtru|turceasca|ibric)\b/, on: (x) => /Cafea|Semip|Altele|Alimente|Băuturi nealcoolice/.test(x.group) });
nothing(coffee + '|ristretto|lungo');
kind('drinks/Cacao', 'cacao\\w*|nesquik|(?:pudra |praf |)(?:de |)cacao', { no: /\b(cereale|bato[an]\w*|biscuiti|lapte|pc unt|unt|capsule|ulei|boabe|miez)\b/, on: (x) => !['Vin', 'Cereale', 'Ciocolată', 'Lactate', 'Lapte', 'Iaurturi', 'Lapte praf'].includes(x.group) });
kind('drinks/Sirop', 'sirop\\w*', { no: /\b(tuse|agave|artar|curmale|raceala|imun\w*|copii|propolis|gat|sodastream cu)\b/ });
kind('drinks/Gheață', '(?:cuburi |cub |)(?:de |)gheata');
kind('drinks/Energizant', 'energiz\\w*|energ|energy|red bull|(?:bautura|baut|bt|b) (?:\\w+ )?energ\\w*|hell|monster|burn', { no: /\b(bato[an]\w*|gel|capsule|tablete|ceai)\b/, on: (x) => DRINK.has(x.group) || x.group === 'Altele' || x.group === 'Semipreparate' });
kind('drinks/Cola', '(?:bautura |baut |)(?:rac\\w* |carb\\w* |)(?:coca ?cola|pepsi|cola)', { no: /\b(jele\w*|gum\w*|bomboane|acad\w*|sirop|baton)\b/, on: (x) => !SWEET.has(x.group) || /\b\d* ?(?:l|ml)\b/.test(x.t) });
kind('drinks/Apă minerală', '(?:apa|a) .*', { yes: /\b(carbogaz\w*|carb|carbo|minerala|min|gazoasa|acidulata|perlat\w*|spark\w*|frizzante|usor carb\w*)\b/, no: /\b(plata|necarb\w*|plat|gura|micel\w*|toaleta|parfum|tonica|oxigenata|ar|aroma|aromat\w*|gust|lamaie|lime|menta|vitamin\w*|cirese|fara gaz|spray|still)\b/ });
kind('drinks/Apă plată', 'apa|a plata', { no: /\b(gura|micel\w*|toaleta|parfum|tonica|oxigenata|ar|aroma|aromat\w*|gust|lamaie|lime|menta|cocos|trandafiri|fiarta|distilata|carbogaz\w*|carbo|carb|vitamin\w*|sugari|bebe\w*|spray|thermal|flori|mare|capsuni|piersica|proteic\w*|mere)\b/ });
nothing('apa');
kind('drinks/Suc carbogazos', '(?:limonad\\w*|fanta|sprite|mirinda|7 ?up|schweppes|kinley|frutti fresh|mountain dew|dr pepper|orangina|(?:suc|bautura|baut|racoritoare|bautur\\w*) (?:\\w+ )?(?:carbo\\w*|carb|cola|racoritoar\\w* carbo\\w*))', { no: /\b(necarb\w*|sirop|jeleuri|vin|vodka|bere)\b/, on: (x) => DRINK.has(x.group) });
kind('drinks/Suc de fructe', 'suc|sucuri|sucul|nectar\\w*|nec|nect|smoothie|juice', { no: /\b(rosii|tomate|sfecla|varza|lamaie concentrat|concentrat de lamaie|aloe|muraturi|suzeta|copii|hipp|bebe\w*|carbo\w*|morcov rosu|energ\w*)\b/, on: (x) => !['Vin', 'Ciocolată', 'Lapte praf', 'Conserve', 'Lactate'].includes(x.group) });
nothing('suc|sucuri|sucul|nectar\\w*|bautur\\w*|baut|bt|smooth\\w*|smuti|limonad\\w*|shot|shake|kombucha|tonic|cocktail|mocktail|sampanie copii|must|cooler|radler');

// Alcohol
kind('alcohol/Cidru', 'cidru|cider|somersby|strongbow');
kind('alcohol/Bere fără alcool', 'bere|beer|birra|bier', { on: (x) => x.zero });
kind('alcohol/Bere', 'bere|beer|birra|bier', { on: (x) => !SWEET.has(x.group) && !['Condimente', 'Dezinfectanți'].includes(x.group), no: /\b(pahar|halba|drojdie|cooler|radler|sampon|aluat|snack)\b/ });
nothing('bere|vin fiert|otet vin|ministicle');
kind('alcohol/Prosecco', 'prosecco|spumant\\w*|spum|sampan\\w*|champagne|cava|asti|(?:vin |)(?:spumant|spumos|frizzant\\w*|petiant|perlant)', { no: /\b(copii|fara alcool|0%|0_0%)\b/, on: (x) => !SWEET.has(x.group) });
kind('alcohol/Whisky', 'whisk\\w*|bourbon|scotch', { no: /\b(burete|cola|sos)\b/ });
kind('alcohol/Vodcă', 'vodk\\w*|vodc\\w*');
kind('alcohol/Gin', 'gin', { no: /\b(tonic|0%|0_0%)\b/, on: (x) => !SWEET.has(x.group) });
kind('alcohol/Rom', 'rom|rum|ron', { no: /\b(bato[an]\w*|esenta|praline|ciocolata)\b/, on: (x) => ['Vin', 'Băuturi alcoolice', 'Bere', 'Altele'].includes(x.group) && !/\btam\w*\.? rom/.test(x.t) });
kind('alcohol/Coniac', 'coniac|cognac|brandy|vinars\\w*');
kind('alcohol/Țuică', 'tuic\\w*|palinc\\w*|rachiu|horinc\\w*|slibovit\\w*', { on: (x) => !SWEET.has(x.group) });
kind('alcohol/Vermut', 'verm\\w*');
kind('alcohol/Aperitiv', 'aperitiv\\w*|aperol\\w*|campari|bitter', { on: (x) => ['Vin', 'Băuturi alcoolice', 'Bere', 'Băuturi nealcoolice'].includes(x.group), no: /\b(ciocolata|kinley|schweppes|lemon|orange)\b/ });
kind('alcohol/Lichior', 'lichior\\w*|liqueur|lich|afinata|visinata', { on: (x) => !SWEET.has(x.group) });
const wine = '(?:vin|vn|tam|feteasca|fet|merlot|cabernet|cab|pinot|syrah|shiraz|sauvignon|sauv|chardonnay|chard|chardo\\w*|riesling|riesl|muscat|tamaioasa|busuioaca|grasa|crampo\\w*|zinfandel|malbec|tempranillo|primitivo|chianti|montepulciano|sangiovese|rose|roze|rosu|alb|cuvee|cotnari|galbena|francusa|viorica|negru de dragasani|novac|burgund|babeasca|rara neagra|traminer|sec|demisec|dms|dmd|appassimento|rioja|barolo|bordeaux|gewurz\\w*|verdejo|albarino|alvarinho|cab sauv)';
const RED = /\b(rosu|ros|red|rosso|tinto|rouge|merlot|cabernet|cab|syrah|shiraz|neagra|neg|ngr|malbec|tempranillo|primitivo|chianti|montepulciano|sangiovese|burgund|novac|rioja|barolo|appassimento|negroamaro|nero|sange|negru|zinfandel|carmenere|saperavi|pinot n|pinot noir)\b/;
const PINK = /\b(rose|roze|roz|rosato|rosado|busuioaca|blush|pink)\b/;
const WHITE = /\b(alb|alba|alb[ae]|white|bianco|blanc|bl|chardonnay|chard|chardo\w*|riesling|riesl|muscat|tamaioasa|tam|grasa|cramposie|crampo\w*|regala|viorica|galbena|francusa|traminer|gewurz\w*|verdejo|albarino|alvarinho|pinot gri\w*|sauvignon|sauv|aligote|greco|vermentino|gavi)\b/;
const isWine = (x) => ['Vin', 'Băuturi alcoolice'].includes(x.group) && !/\b(spumant|spumos|prosecco|cava|cioco\w*|ciocolata|pahar|vermut|whisky|gin|vodka|rom|coniac|pungi?)\b/.test(x.t.replace(/\btam\w* rom\w*/, ''));
kind('alcohol/Vin rose', wine, { on: (x) => isWine(x) && PINK.test(x.t) });
kind('alcohol/Vin alb', wine, { on: (x) => isWine(x) && WHITE.test(x.t) && !(/\b(rosu|red|neagra|merlot|syrah|noir)\b/.test(x.t) || (/\b(cabernet|cab)\b/.test(x.t) && !/\b(alb|blanc de)\b/.test(x.t))) });
kind('alcohol/Vin roșu', wine, { on: (x) => isWine(x) && RED.test(x.t) });
nothing(wine);

// Frozen
nothing('(?:pizza|pizz) (?:\\w+ ){0,3}(?:condim\\w*|blat\\w*|sos|faina)|blat pizza');
kind('frozen/Pizza congelată', '(?:mini |)pizz\\w*', { on: (x) => /ongelat|Semipreparate|Patiserie|Mâncare/.test(x.group), no: /\b(condim\w*|sos|chips|biscuiti|snack|aluat|faina|crackers|\d\d g|blat)\b/ });
kind('frozen/Nuggets', 'nugg\\w*');
kind('frozen/Colțunași', 'coltun\\w*|papanas\\w*|pierog\\w*');
kind('frozen/Cartofi prăjiți congelați', 'cartof\\w*', { on: (x) => x.frozen || /ongelat/.test(x.group) || /\b(prajit\w*|pai|wedges|mccain|aviko|farm frites)\b/.test(x.all) && !SWEET.has(x.group), no: /\b(piure|gratin|crochete|salata|chips|condim\w*|noi)\b/ });
kind('frozen/Spanac congelat', 'spanac\\w*', { on: (x) => x.frozen || /ongelat/.test(x.group), no: /\b(lasagna|placinta|sos|crema)\b/ });
kind('frozen/Legume congelate', '(?:legume|leg)', { on: (x) => x.frozen || /ongelate/.test(x.group), no: /\b(burger|nugg\w*|orez|paste)\b/ });
kind('frozen/Fructe de pădure congelate', '(?:fructe|fr) (?:de |)pad\\w*', { on: (x) => x.frozen || /ongelate|Fructe/.test(x.group) });
kind('frozen/Înghețată', 'inghet\\w*|ingh|inghe|inght|ing|icecream|ice cream|sorbet', { on: (x) => x.group === 'Înghețată' || /\b(inghet\w*|ingh)\b/.test(x.t), no: /\b(praf|cornete goale|topping|lingura)\b/ });
nothing('inghet\\w*|ingh|ing|topping\\w*|cornet\\w*');

// Fruit and vegetables: only from the fresh shelves, never the juice, the jam or the frozen bag.
const fresh = (name, head, opt = {}) => kind(`veg/${name}`, head, { ...opt, on: (x) => FRESH.has(x.group) && !x.frozen && !/\b(congel\w*|suc|uscat\w*|desh\w*|confiat\w*|conserv\w*|murat\w*|otet|saramura|copt\w*|gatit\w*|umplut\w*|umpluti|ceai|piure|smoothie|chips|liofil\w*|seminte|sirop|compot|prajit\w*|crema|pudra|macinat\w*|aroma|salata|ml|l)\b/.test(x.t) });
fresh('Cartofi dulci', 'cartof\\w* (?:\\w+ )?dulc\\w*|batat\\w*'); fresh('Cartofi', 'cartof\\w*'); fresh('Ceapă verde', 'ceapa (?:\\w+ )?verde'); fresh('Ceapă', 'ceapa', { no: /\b(tocata|crocanta)\b/ });
fresh('Morcovi', 'morcov\\w*'); fresh('Usturoi', 'usturoi'); fresh('Roșii cherry', '(?:rosii|tomate) (?:\\w+ )?(?:cherr?y|cocktail|datterin\\w*|ciorchine mini)'); fresh('Roșii', 'ros[iu]i|rosie|tomat\\w*');
fresh('Castraveți', 'castrav\\w*'); fresh('Ardei iute', 'ardei (?:iut\\w*|chili|jalap\\w*)|chili'); fresh('Ardei gras', 'ardei (?:gras\\w*|rosu|galben|verde|kapia|capia|mix|tricolor)'); fresh('Varză albă', 'varza (?:alba|dulce|noua|timpurie)'); fresh('Salată verde', '(?:salata|sal) (?:verde|iceberg|eisberg|romana|lollo|mix|baby)');
fresh('Rucola', 'rucola'); fresh('Spanac', 'spanac'); fresh('Dovlecei', 'dovlece\\w*|zucchini'); fresh('Vinete', 'vinet\\w*|vanata'); fresh('Broccoli', 'broc\\w*'); fresh('Conopidă', 'conopid\\w*'); fresh('Ciuperci', 'ciuperc\\w*|champignon\\w*|pleurotus'); fresh('Porumb', 'porumb\\w*'); fresh('Dovleac', 'dovleac\\w*'); fresh('Avocado', 'avocado\\w*');
fresh('Pătrunjel', 'patrunjel\\w*'); fresh('Mărar', 'marar\\w*'); fresh('Leuștean', 'leustean\\w*'); fresh('Busuioc', 'busuioc\\w*'); fresh('Ridichi', 'ridich\\w*'); fresh('Ghimbir', 'ghimbir');
fresh('Mere', 'mere|mar'); fresh('Pere', 'pere|para'); fresh('Banane', 'banan\\w*'); fresh('Portocale', 'portocal\\w*'); fresh('Mandarine', 'mandarin\\w*|clementin\\w*'); fresh('Lămâi', 'lamai\\w*'); fresh('Lime', 'lime'); fresh('Struguri', 'strugur\\w*'); fresh('Căpșuni', 'capsun\\w*'); fresh('Afine', 'afin\\w*'); fresh('Piersici', 'piersic\\w*|nectarin\\w*'); fresh('Cireșe', 'cires\\w*'); fresh('Pepene roșu', 'pepene (?:rosu|verde)'); fresh('Pepene galben', 'pepene galben'); fresh('Kiwi', 'kiwi'); fresh('Ananas', 'ananas'); fresh('Mango', 'mango');
nothing('ros[iu]i|tomat\\w*|cartof\\w*|ceapa|usturoi|morcov\\w*|ciuperc\\w*|porumb\\w*|vinet\\w*|ardei\\w*|spanac\\w*|mere|mar|pere|para|banan\\w*|portocal\\w*|lamai\\w*|lime|mango|ananas|capsun\\w*|afin\\w*|piersic\\w*|cires\\w*|visin\\w*|legume|fructe|ghimbir|menta|dovleac\\w*|sfecl\\w*|telina|masline');

// Cleaning, care, home: few of these have prices; the full first words are enough.
nothing('pahar\\w*|farfuri\\w*|cana|set|jucari\\w*|cadou\\w*|pachet cadou');
kind('pets/Hrană umedă de pisici', '(?:hrana|mancare|plic|plicuri)(?= .*\\b(?:pisic\\w*)\\b)(?= .*\\b(?:umeda|plic\\w*|sos|aspic|conserva|pate)\\b)');
kind('pets/Hrană uscată de pisici', '(?:hrana|mancare)(?= .*\\b(?:pisic\\w*)\\b)(?= .*\\buscata\\b)');
kind('pets/Hrană umedă de câini', '(?:hrana|mancare|plic|plicuri)(?= .*\\b(?:cain\\w*)\\b)(?= .*\\b(?:umeda|plic\\w*|sos|aspic|conserva|pate)\\b)');
kind('pets/Hrană uscată de câini', '(?:hrana|mancare)(?= .*\\b(?:cain\\w*)\\b)(?= .*\\buscata\\b)');
nothing('hrana|mancare|recompens\\w*');
kind('cleaning/Tablete de spălat vase', '(?:tablete|tab|detergent|det|capsule) (?:\\w+ ){0,3}(?:masina|mas|vase automat\\w*)(?: .*vase)?');
kind('cleaning/Detergent de vase', '(?:detergent|det|solutie|lichid) (?:\\w+ ){0,2}vase');
kind('cleaning/Capsule de rufe', '(?:capsule|caps|detergent capsule|det caps) (?:\\w+ ){0,3}rufe');
kind('cleaning/Balsam de rufe', 'balsam (?:\\w+ ){0,2}rufe');
kind('cleaning/Detergent de rufe', '(?:detergent|det) (?:\\w+ ){0,3}(?:rufe|automat|pudra|lichid|color)');
kind('cleaning/Înălbitor', 'inalbitor\\w*|clor', { no: /\b(piscin\w*)\b/ });
kind('cleaning/Lavete', 'lavet\\w*'); kind('cleaning/Mop', 'mop(?:ul|uri)?'); kind('cleaning/Găleată', 'galeat\\w*'); kind('cleaning/Mănuși de menaj', 'manusi (?:\\w+ ){0,2}menaj\\w*'); kind('cleaning/Bureți de vase', 'buret\\w* (?:\\w+ ){0,2}vase');
kind('cleaning/Soluție de toaletă', '(?:solutie|gel|odorizant|bloc|dezinfectant) (?:\\w+ ){0,2}(?:wc|toalet\\w*)'); kind('cleaning/Soluție de geamuri', '(?:solutie|spray) (?:\\w+ ){0,2}(?:geam\\w*)'); kind('cleaning/Soluție de bucătărie', '(?:solutie|spray|degresant) (?:\\w+ ){0,2}bucatari\\w*|degresant'); kind('cleaning/Soluție de baie', '(?:solutie|spray) (?:\\w+ ){0,2}baie|anticalcar'); kind('cleaning/Soluție de pardoseli', '(?:solutie|detergent) (?:\\w+ ){0,2}pardosel\\w*');
kind('home/Hârtie igienică', 'hartie igien\\w*|hart igien\\w*'); kind('home/Role de bucătărie', '(?:rola|role|prosoape|prosop) (?:\\w+ ){0,2}(?:bucatarie|hartie)'); kind('home/Hârtie de copt', 'hartie (?:de |)copt');
kind('home/Lumânări', 'lumanar\\w*'); kind('home/Aprinzător de foc', 'aprinzat\\w*'); kind('home/Cărbuni', 'carbune (?:\\w+ )?grat\\w*|mangal|carbuni|brichete (?:\\w+ )?(?:carbune|gratar)'); kind('home/Saci menajeri', 'saci (?:\\w+ )?(?:menaj\\w*|gunoi)'); kind('home/Folie alimentară', 'folie aliment\\w*'); kind('home/Folie de aluminiu', 'folie (?:de |)alumin\\w*');
kind('body/Șervețele umede', 'servet\\w* umed\\w*'); kind('body/Șervețele nazale', 'servet\\w* nazal\\w*|batiste'); kind('home/Șervețele', 'servet\\w*', { no: /\b(incont\w*|umed\w*|demach\w*|bebe\w*|intim\w*)\b/ });
kind('body/Săpun lichid', 'sapun lichid|sapun .*(?=\\b(?:ml|l)\\b)'); kind('body/Săpun', 'sapun\\w*'); kind('body/Șampon', 'sampon\\w*', { no: /\b(copii|bebe\w*|caini|covoare)\b/ }); kind('body/Gel de duș', 'gel (?:de |)dus'); kind('body/Pastă de dinți', 'pasta (?:de |)dint\\w*'); kind('body/Periuță de dinți', 'periut\\w* (?:de |)dint\\w*|periuta'); kind('body/Absorbante', 'absorbant\\w*', { no: /\bzilnic\w*/ }); kind('body/Absorbante zilnice', 'absorbant\\w*'); kind('body/Tampoane', 'tampo\\w*'); kind('body/Dischete demachiante', 'dischet\\w*'); kind('body/Vată', 'vata', { no: /\b(zahar|minerala|bete)\b/ }); kind('body/Deodorant', 'deodorant\\w*|antiperspirant\\w*'); kind('body/Aparat de ras', 'aparat\\w* (?:de |)ras');
kind('health/Vitamina C', '(?:\\w+ )?vitamina c|vit c'); kind('health/Magneziu', '(?:\\w+ )?magneziu'); kind('health/Vitamine', 'vitamin\\w*|multivitamin\\w* (?:tablete|efervescent\\w*|capsule)', { no: /\b(baut\w*|apa|suc|nectar|ml|l)\b/, on: (x) => !DRINK.has(x.group) }); kind('health/Plasturi', 'plastur\\w*', { no: /\bdetox\b/ }); kind('health/Măști', 'mast[ai]|masti', { no: /\b(fata|par|ten|gel|ochi|hidrat\w*|servetel)\b/ }); kind('health/Alcool sanitar', 'alcool sanitar'); kind('health/Dezinfectant de mâini', '(?:dezinfectant|gel|igienizant) (?:\\w+ ){0,2}maini'); kind('health/Pastile de gât', 'pastile (?:de |)gat');
kind('baby/Scutece', 'scutec\\w*'); kind('baby/Suzetă', 'suzet\\w*'); kind('baby/Biberon', 'biberon\\w*');

// What some brands make, when the name says nothing else ("TUBORG 0.5L DZ", "PRINGLES ORIGINAL").
const ONE = [
  ['drinks/Cola', /^(coca cola|pepsi)$/, (x) => (DRINK.has(x.group) || (!SWEET.has(x.group) && /\b(l|ml|dz|sgr)\b/.test(x.t))) && !/\b(fanta|madness|pulpy|inghet\w*|ingh|sprite|schweppes|cappy|fuze\w*|dorna|energ\w*|kinley|lipton|mirinda|monster|7 ?up|ceai|topo|adria|evervess|prigat|bake)\b/.test(x.raw)],
  ['drinks/Suc carbogazos', /^(fanta|sprite|mirinda|7up|7 up|schweppes|kinley|frutti fresh|dr pepper|mountain dew|orangina)$/, (x) => DRINK.has(x.group) && !/\bsirop\b/.test(x.t)],
  ['drinks/Energizant', /^(red bull|monster\w*|monster energy|hell|burn|tiger|rockstar)$/, (x) => DRINK.has(x.group)],
  ['drinks/Suc de fructe', /^(prigat|cappy|santal|granini|pfanner|rauch|tymbark|tedi|natura?lis|amita)$/, (x) => DRINK.has(x.group) && FRUIT.test(x.t) && !/\b(ceai|tea|carbo\w*|fizzy|limonada|apa|energ\w*|sirop)\b/.test(x.raw)],
  ['drinks/Ice tea', /^(fuzetea|fuze tea|nestea)$/, (x) => DRINK.has(x.group) && !/\btableta\b/.test(x.t)],
  ['sweets/Chipsuri', /^(pringles|lay s|lays|chio|chio chips)$/, (x) => ['Snacksuri', 'Cofetărie și dulciuri', 'Patiserie'].includes(x.group) && !/\b(tortilla\w*|popcorn|sos|salsa|dip|stick\w*|covrig\w*|alune|exxtra|nuts|arahide|pufuleti|mix|snack)\b/.test(x.t)],
  ['sweets/Nachos', /^doritos$/, (x) => !/\bsos|dip\b/.test(x.t)],
  ['sweets/Gumă de mestecat', /^(orbit|airwaves|5 gum|winterfresh|hubba bubba)$/, () => true],
  ['sweets/Batoane', /^(snickers|twix|mars|bounty|lion|kitkat|kit kat|knoppers)$/, (x) => ['Ciocolată', 'Cofetărie și dulciuri', 'Snacksuri'].includes(x.group) && !/\b(bomb\w*|celebration\w*|drajeu\w*|mix|cereale|crema|desert|pasta|zatar)\b/.test(x.t)],
  ['sweets/Bomboane', /^(tic tac|mentos)$/, (x) => SWEET.has(x.group) && !/\b(guma|gum)\b/.test(x.t)],
  ['sweets/Cremă de ciocolată', /^nutella$/, (x) => !/\b(bri\w*|crois\w*|bat\w*|b|biscuit\w*|bisc|ready|go|inghet\w*|muffin\w*|sticks?|donut\w*)\b/.test(x.t) && x.group !== 'Înghețată'],
  ['alcohol/Cidru', /^(strongbow|somersby)$/, (x) => ['Bere', 'Vin', 'Băuturi nealcoolice', 'Băuturi alcoolice'].includes(x.group) && !x.zero],
  ['pantry/Sos picant', /^tabasco$/, (x) => x.group !== 'Conserve'],
  ['pantry/Condimente', /^(vegeta|delikat)$/, (x) => !['Semipreparate', 'Conserve'].includes(x.group) && !/\b(broc\w*|cub\w*|noodles?|bors|supa|sos|pasta|prot|gust de (?:gaina|vita) cub)\b/.test(x.t)],
  ['drinks/Cacao', /^nesquik$/, (x) => ['Băuturi nealcoolice', 'Cafea și ceai', 'Cafea'].includes(x.group) && !/\b(caps\w*|cereale|nap\w*|baton|lapte)\b/.test(x.t)],
  ['drinks/Capsule de cafea', /^(nescafe |)(dolce gusto|tassimo|cafissimo)$/, (x) => /Cafea/.test(x.group) && !/\b(choc\w*|cacao|ceai|tea|nesquik|aparat)\b/.test(x.t)],
  ['dairy/Iaurt cu fructe', /^danonino$/, (x) => ['Iaurturi', 'Lactate'].includes(x.group) && FRUIT.test(x.t)],
  ['sweets/Biscuiți', /^(oreo|belvita|eugenia|tuc|leibniz)$/, (x) => SWEET.has(x.group) && x.group !== 'Înghețată' && !/\b(baton|cereale|croissant|wafer|nap\w*|pudra|cornet|la strada)\b/.test(x.t)],
];
const TASTES = /^drinks\/(?!Cap|Cacao)|Gumă|Bomboane|Cidru|picant|Condimente|Iaurt/;
const beerGroup = (x) => x.group === 'Bere' && !/\b(cidru|cider|somersby|strongbow|radler|cooler|lemon|lam\w*|grapefruit|vin|whisky|vodka|gin|rom|lichior|cocktail|tuica|coniac|spritz|pahar|visinata|tequila|jagermeister|vinars|palinca|limoncello|spumant|energizant|suc|cola|apa|tonic|hard|jack|breezer|smirnoff)\b/.test(x.raw);

// Second look at the few names that begin like the product and are something else. `not`: words anywhere in the
// name, `off` / `only`: shop categories, `first`: the head word must open the name (after the brand).
const PASTRY = /Patiserie|Cofetărie|Ciocolată/;
const SAYS = /^(tortilla|salam .*|corn flakes|iaurtul.*|crap.*|file de .*|cotlet.*|aripi.*|chifl.*|masline.*|kaizer|pizza .*|sardine|otet.*|apa crai\w*|grasa.*|roze .*)$/;
const GUARD = {
  'bakery/Tort': { not: /\b(gelle|gelee|gele)\b/ },
  'frozen/Fructe de pădure congelate': { not: /\b(\w*rulou\w*|prajitur\w*|tort|inghet\w*)\b/ },
  'pantry/Drojdie': { not: /\b(vel pitar|paine)\b/ },
  'pantry/Linte': { not: /\bspirale\b/ },
  'sweets/Bomboane': { not: /\b(ndg|nescafe|dolce gusto|tassimo|starbucks)\b/ },
  'sweets/Semințe': { not: /\b(vel pitar|gourmand|paine)\b/ },
  'alcohol/Aperitiv': { not: /\b(peroni|platou|bitter lem\w*|carbo|sgr platou)\b/ },
  'alcohol/Coniac': { off: PASTRY, not: /\bpralin\w*/ },
  'alcohol/Gin': { off: /Ceai|Condimente|Semipreparate/ },
  'alcohol/Lichior': { not: /\b(?:det|sap|sano|igien\w*|rufe|vase)\b/, off: /Dezinfec|Ap[ăa] / },
  'alcohol/Vermut': { not: /\bverm(?:i\w*|ent\w*)\b/, off: /Paste|Patiserie|Condimente|Smântână/ },
  'alcohol/Whisky': { off: /Condimente|Cofetărie/, not: /\bvanil\w*/ },
  'baby/Biscuiți pentru bebeluși': { off: /Patiserie|Snacks/ },
  'bakery/Baghetă': { not: /\b(zahar|pui|somon|pescar\w*|br|branza|porumb|crispy|sunca|sandwich)\b/, off: /Zahăr|Brânzeturi|Mâncare/ },
  'bakery/Lipii': { not: /\b(branza|airfryer|pui)\b/ },
  'body/Săpun': { not: /\b(burete|detergent)\b/ },
  'dairy/Brânză de vaci': { not: /\b(dus|bai|baie)\b/ },
  'dairy/Lapte': { not: /\b(gust|joe|cacao|desert|burger|snack|prep|preparat|alim|milch|bau|silymarin|no milk|ayran|cas|bimbo\w*|riter\w*|hipp|cereale|miez|praj\w*|granulat)\b/, off: /Frișcă|Brânzeturi|Cafea|Pâine/ },
  'dairy/Lapte vegetal': { not: /\b(praj\w*|prajit|prep|milka|kinder|ciocolata|conserva|nata|necarb\w*)\b|lapte (?:de |din )?cocos/ },
  'dairy/Budincă': { not: /\borez\b/ },
  'dairy/Mozzarella': { not: /\bviolife\b/ },
  'dairy/Ouă': { not: /\b(gyermelyi|fundite|fidea|penne|pene|rigate|paste|taitei|albus)\b/, only: /Ouă|Lactate|Alimente de bază|Altele/ },
  'dairy/Unt': { off: /Cafea|Snacks/ },
  'deli/Bacon': { only: /Mezeluri|Salamuri|Porc|Carne|Semipreparate$/, not: /\b(mac|cheese|burger|chips)\b/ },
  'deli/Hummus': { not: /\brulouri\b/ },
  'deli/Măsline': { not: /\b(ulei|frunze|maslin)\b/ },
  'deli/Prosciutto': { not: /\b(pizza|curcan|copt)\b/ },
  'deli/Salată de icre': { not: /\b(sarate)\b/ },
  'deli/Șuncă': { not: /\b(cappelletti|tortel\w*|raviol\w*|crois\w*|pizza)\b/ },
  'deli/Tofu': { not: /\b(crochete|bowl|burger)\b/ },
  'drinks/Cacao': { first: true, not: /\b(inghet\w*|ice|ml|crema|cr|desert|delice|max|biscuiti|minieclere|kinder|bueno|nutella)\b/, off: /Panificație|Snacks/ },
  'drinks/Energizant': { not: /\b(pepene galia|galia)\b/ },
  'drinks/Suc carbogazos': { not: /^(?!.*\b(?:mirinda|7 ?up|fanta|sprite|schweppes|kinley|mountain)\b).*\b(?:pepsi|coca cola)\b/ },
  'frozen/Aluat foietaj': { not: /\b(glazura|kat|tat|capsuni|cioco\w*|umplut\w*)\b/ },
  'frozen/Colțunași': { not: /\bpapanasi\b/ },
  'frozen/Mazăre congelată': { not: /\b(carne|pui|mancare)\b/ },
  'frozen/Nuggets': { not: /\bveg\w*/ },
  'frozen/Spanac congelat': { not: /\b(gnoc\w*|ricota|ricotta|pizza)\b/ },
  'health/Magneziu': { not: /\b(apa|ml|l|mineral)\b/ },
  'health/Vitamina C': { not: /\b(airwaves|jel|gum\w*)\b/, off: /Sucuri/ },
  'health/Vitamine': { not: /\b(mentos|gum|jele\w*)\b/ },
  'dairy/Cremă de brânză': { not: /\b(milka|cioc\w*)\b/ },
  'dairy/Cașcaval': { not: /\bcordon\b/ },
  'drinks/Apă minerală': { not: /\bton\b/ },
  'drinks/Apă plată': { not: /\bton\b/ },
  'pantry/Condimente': { off: /^Ulei/ },
  'pantry/Paste': { not: /\bmacarons\b/ },
  'sweets/Stafide': { not: /\b(cioc\w*|draje\w*|panettone|cozonac)\b/ },
  'meat/Aripi de pui': { off: /Vin/, not: /\b(porc|curcan|rata)\b/ },
  'meat/Carne de curcan': { not: /\b(cordon|hamburger|burger|inimi|pipote|snitel|gatit)\b/ },
  'meat/Carne de vită': { not: /\b(hamburger\w*|cheeseburger|burta|obraji)\b/ },
  'meat/Carne tocată': { not: /\b(veg|alt)\b/ },
  'meat/Ceafă de porc': { off: /Mezeluri|Vită|Patiserie/, not: /\b(vita|angus|oaie)\b/ },
  'meat/Coaste de porc': { only: /Porc|Carne proaspătă|Carne congelată/, not: /\b(fasole|pui)\b/ },
  'meat/Cotlet de porc': { off: /Mezeluri/, not: /\b(haiduc\w*|afum\w*)\b/ },
  'meat/Creveți': { not: /\b(pelete|cipsuri|chips)\b/, off: /Condimente|Alimente de bază|Mâncare/ },
  'meat/Piept de pui': { off: /Condimente|Conserve|Mâncare|Semipreparate|Mezeluri/, not: /\b(veg|cordon|strips|conserva)\b/ },
  'meat/Pui întreg': { off: /Semipreparate|Mâncare/ },
  'meat/Pulpe de pui': { off: /Semipreparate|Mâncare|Mezeluri/ },
  'meat/Somon': { off: /Conserve|Condimente|Mâncare|Snacks|Mezeluri/, not: /\b(carpaccio|af|pane|orez|tomat|fume|frigarui|sashimi)\b/ },
  'pantry/Cereale': { not: /\b(sandw\w*|dovleac|bato[an]\w*|corny)\b/ },
  'pantry/Fasole uscată': { not: /\b(muguri|fina|verde|intreaga|galbena)\b/ },
  'pantry/Făină': { not: /\bdrojdie\b/ },
  'pantry/Gem': { not: /\b(buseuri|briosa|croissant|biscuiti|clatite|praji|prajitura)\b/ },
  'pantry/Griș': { not: /\b(galust\w*|banan\w*|ul|saltelli|crifill|mar|fructe)\b/, off: /Iaurturi|Lapte/ },
  'pantry/Miere': { not: /\b(burger|compri\w*|desert|propolis|tablete)\b/ },
  'pantry/Orez': { not: /\b(bibimbap|exp|expandat|picant)\b/ },
  'pantry/Pastă de tomate': { not: /\b(yum|legume)\b/ },
  'pantry/Piper': { off: /Salamuri|Mezeluri|Brânzeturi|Snacks/ },
  'pantry/Sare': { off: /Fructe|Snacks/, not: /\b(bake rolls|copt|pestr\w*|covri\w*)\b/ },
  'pantry/Ton la conservă': { off: /^Pește/, not: /\b(rosu proaspat|steak)\b/ },
  'pantry/Ulei': { not: /\b(sprot\w*|chia|ierburi|cimbru|usturoi|trufe|masline|masl|picant)\b/ },
  'pantry/Ulei de măsline': { not: /\b(ton|sprot\w*|legume|rosii uscate)\b/ },
  'pantry/Unt de arahide': { not: /\b(desert|baton)\b/ },
  'pantry/Zahăr': { not: /\b(fara|f|zero|0|melasa|ghimbir|vata)\b/, off: /Sucuri|Băuturi|Iaurturi|Lactate|Mezeluri|Ceai/ },
  'pantry/Zahăr vanilat': { not: /\b(ars|cr)\b/, off: /Iaurturi/ },
  'sweets/Alune': { only: /Snacks|Fructe|Alimente de bază|Condimente|Conserve|Cofetărie|Unt/, not: /\b(cr|crema|felii|ciocolata|cioco|cioc|biscuiti|choco|milka|heidi|m m|mister choc|kinder)\b/ },
  'sweets/Caju': { off: /Brânzeturi|Înghețată/, not: /\b(milka|spec)\b/ },
  'sweets/Cremă de ciocolată': { not: /\b(somon|carne|pasare|minicroissant|croiss\w*|oet|oetker|fistic|legume)\b/ },
  'sweets/Migdale': { first: true, not: /\b(inghet\w*|draj\w*|cioco\w*|cioc|alba|heidi|starbucks|forest)\b/ },
  'sweets/Nuci': { first: true, off: /Iaurturi|Lactate|Vită|Ciocolată|Patiserie/, not: /\b(coz|cozonac|cirese|verzi|caju|rom|cioc|activia)\b/ },
  'sweets/Fructe uscate': { not: /\b(ciocolata|cioco|cioc)\b/ },
  'sweets/Sticksuri': { not: /\b(tartinabil|napolitana|fineti)\b/, off: /Unt/ },
};
const passes = (id, x, first) => {
  const g = GUARD[id];
  if (id?.startsWith('veg/') && /\b(crass+h|red bull|danonino|rulou|frutivo|radacina|stir fry|taiati|marar ust)\b/.test(x.all)) return false;
  return !g || !((g.not && g.not.test(x.all)) || (g.off && g.off.test(x.group)) || (g.only && !g.only.test(x.group)) || (g.first && !first));
};

export function makeMatcher(path) {
  const known = new Set(JSON.parse(readFileSync(path, 'utf8')).map((e) => e.id));
  for (const k of K) if (k.id && !known.has(k.id)) throw new Error(`${k.id} is not in the catalogue`);
  const JUNK = /^(?:(?:dr|sgr|pm|oug|eco|bio|mpk|z|sv|u|pachet|pack|pach|mix|promo|nou|new|set|b|mega|pce|pouce|crf|k|klc|spec|special\w*|premium|mini|maxi|clasic|classic|original|selection|deluxe|\d\S*|x|g|kg|ml|buc|xl|l|n|s|m) )+/;
  return (name, brand = '', group = '') => {
    const raw = words(name);
    const b = words(brand);
    // A meal deal ("MENIU NUGGETS 120G+CARTOFI+PEPSI") is several things at once.
    if (/^(?:m|meniu) .*\b(?:pepsi\w*|cola|cartofi)\b|\bhot ?dog ?cabanos/.test(raw)) return null;
    // The name without its brand, wherever it stands; brands that are also what the product is (Cola) are kept apart.
    let t = ` ${raw} `;
    // "Tortilla" or "Salam de Sibiu" as a brand still says what it is.
    const says = SAYS.test(b);
    for (const own of b && !says ? [b, b.replace(/ s$/, '')] : []) t = t.split(` ${own} `).join(' ');
    t = t.trim().replace(/ +/g, ' ').replace(/^lapt\w* cu caimac /, '');
    const lead = t.replace(JUNK, '');
    if (lead && !/^(mix|spec)/.test(t)) t = lead;
    const x = {
      t, raw, all: `${b} ${raw}`, group, head: '',
      zero: /\b(na|fara alc\w*|f alc\w*|f alcool|nealc\w*|non alc\w*|0%|0_0%?|0_0|zero|alcool free|alc free|0 0%?|0 % alc|fr alc\w*|free)\b/.test(raw),
      frozen: /\b(edenia|hortex|gradena|bonduelle vapeur|frosta|mccain|aviko|farm frites|vapeur|congel\w*|frozen)\b/.test(`${b} ${raw}`),
      sweets: /^(milka|kinder|lindt|heidi|merci|ritter sport|toblerone|poiana|africana|novi|roshen|schogetten|ferrero)/.test(b),
    };
    const list = t.split(' ');
    let named = false; // the name says what it is; then only a drink or a gum with a flavour may still go by its brand
    search: for (let i = 0; i < list.length; i++) {
      if ((i ? STOP : OPENING).test(list[i])) break;
      const here = list.slice(i).join(' ');
      let hit = false;
      for (const k of K) {
        const m = k.head.exec(here);
        if (!m) continue;
        hit = named = true;
        x.head = here;
        if ((k.yes && !k.yes.test(t)) || (k.no && k.no.test(here)) || (k.on && !k.on(x))) continue;
        if (k.id && passes(k.id, x, i === 0)) return k.id;
        break search;
      }
      if (hit) break; // it is that kind of thing, but not the plain one
    }
    // Now and then the source gives a product somebody else's brand, so the brand must stand in the name too.
    const own = !b || raw.replace(/ /g, '').includes(b.replace(/ /g, '').slice(0, 4)) || (b === 'coca cola' && /\bcola\b/.test(raw));
    for (const [id, re, on] of ONE) if (re.test(b) && (own || id === 'drinks/Capsule de cafea') && on(x) && passes(id, x, true) && (!named || TASTES.test(id))) return id;
    if (!named && beerGroup(x) && !/\b(mix|praj\w*|desert|napolit\w*|pizza|caps|cafea|paine|parmig\w*|plasturi|lumanar\w*|chips|chio|alpro|mission|wraps)\b/.test(x.raw)) return x.zero ? 'alcohol/Bere fără alcool' : 'alcohol/Bere';
    return null;
  };
}
