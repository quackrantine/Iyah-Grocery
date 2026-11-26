/*
 * Bundled DA (Department of Agriculture) Bantay Presyo sample data.
 *
 * This is NOT live data and NOT an official feed. It is a hand-maintained bundle of
 * typical NCR retail ranges for raw goods, used only to prefill a safe (high) estimate.
 * The app labels every one of these as "DA estimate · NCR".
 *
 * To update: edit the values below by hand from the latest DA Bantay Presyo bulletin,
 * then bump CACHE_VERSION in sw.js so installed phones pick up the new file.
 * DA covers NCR raw goods only: no brands, no packaged goods.
 */
window.DA_PRICES = {
  label: 'DA Bantay Presyo · NCR',
  note: 'Bundled sample ranges, not live data. Verify against the latest DA Bantay Presyo.',
  updated: null,
  items: [
    { name: 'Well-milled rice', aliases: ['rice', 'bigas', 'well milled', 'sinandomeng'], unit: 'kg', low: 50, high: 58 },
    { name: 'Regular milled rice', aliases: ['regular rice', 'cheap rice'], unit: 'kg', low: 44, high: 52 },
    { name: 'Pork kasim', aliases: ['kasim', 'pork shoulder', 'pork'], unit: 'kg', low: 280, high: 340 },
    { name: 'Pork liempo', aliases: ['liempo', 'pork belly'], unit: 'kg', low: 320, high: 380 },
    { name: 'Beef brisket', aliases: ['beef', 'brisket'], unit: 'kg', low: 380, high: 450 },
    { name: 'Whole chicken', aliases: ['chicken', 'manok'], unit: 'kg', low: 180, high: 220 },
    { name: 'Chicken breast', aliases: ['breast', 'chicken fillet'], unit: 'kg', low: 240, high: 280 },
    { name: 'Eggs (medium)', aliases: ['egg', 'eggs', 'itlog'], unit: 'pc', low: 7, high: 9 },
    { name: 'Tilapia', aliases: ['tilapia'], unit: 'kg', low: 140, high: 180 },
    { name: 'Bangus (milkfish)', aliases: ['bangus', 'milkfish'], unit: 'kg', low: 180, high: 220 },
    { name: 'Galunggong', aliases: ['galunggong', 'round scad'], unit: 'kg', low: 160, high: 200 },
    { name: 'Tamban', aliases: ['tamban', 'sardine'], unit: 'kg', low: 120, high: 150 },
    { name: 'Squid', aliases: ['squid', 'pusit'], unit: 'kg', low: 300, high: 380 },
    { name: 'Shrimp (suahe)', aliases: ['shrimp', 'hipon', 'suahe'], unit: 'kg', low: 380, high: 450 },
    { name: 'Tomatoes', aliases: ['tomato', 'kamatis'], unit: 'kg', low: 40, high: 70 },
    { name: 'Red onions', aliases: ['onion', 'onions', 'sibuyas', 'red onion'], unit: 'kg', low: 120, high: 180 },
    { name: 'Garlic', aliases: ['garlic', 'bawang'], unit: 'kg', low: 120, high: 160 },
    { name: 'Ginger', aliases: ['ginger', 'luya'], unit: 'kg', low: 100, high: 140 },
    { name: 'Potatoes', aliases: ['potato', 'patatas'], unit: 'kg', low: 90, high: 120 },
    { name: 'Carrots', aliases: ['carrot'], unit: 'kg', low: 80, high: 110 },
    { name: 'Cabbage', aliases: ['cabbage', 'repolyo'], unit: 'kg', low: 60, high: 90 },
    { name: 'Pechay', aliases: ['pechay', 'pak choi'], unit: 'kg', low: 40, high: 60 },
    { name: 'Kangkong', aliases: ['kangkong', 'water spinach'], unit: 'bundle', low: 15, high: 25 },
    { name: 'Eggplant', aliases: ['eggplant', 'talong'], unit: 'kg', low: 50, high: 80 },
    { name: 'Squash', aliases: ['squash', 'kalabasa'], unit: 'kg', low: 40, high: 60 },
    { name: 'String beans', aliases: ['string beans', 'sitaw'], unit: 'kg', low: 60, high: 90 },
    { name: 'Calamansi', aliases: ['calamansi', 'kalamansi'], unit: 'kg', low: 80, high: 120 },
    { name: 'Bananas (lakatan)', aliases: ['banana', 'bananas', 'lakatan', 'saging'], unit: 'kg', low: 60, high: 90 },
    { name: 'Cooking oil', aliases: ['oil', 'mantika'], unit: 'L', low: 70, high: 90 },
    { name: 'Refined sugar', aliases: ['sugar', 'asukal'], unit: 'kg', low: 70, high: 90 },
    { name: 'Salt', aliases: ['salt', 'asin'], unit: 'kg', low: 20, high: 30 },
    { name: 'Munggo', aliases: ['munggo', 'monggo', 'mung beans'], unit: 'kg', low: 80, high: 110 },
  ],
};
