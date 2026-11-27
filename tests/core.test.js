'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../js/core.js');

const NOW = new Date(2026, 10, 27, 12, 0, 0).getTime(); // Fri 27 Nov 2026, local

test('norm/keyOf normalize case, accents and punctuation', () => {
  assert.equal(core.keyOf('  Pork  Kasim '), 'pork kasim');
  assert.equal(core.keyOf('Pechay!'), 'pechay');
  assert.equal(core.keyOf('Café'), 'cafe');
  assert.equal(core.keyOf(''), '');
});

test('parsePrice accepts peso signs, decimals and thousands', () => {
  assert.equal(core.parsePrice('₱45'), 45);
  assert.equal(core.parsePrice('45.50'), 45.5);
  assert.equal(core.parsePrice('1,200'), 1200);
  assert.equal(core.parsePrice('45,50'), 45.5);
  assert.equal(core.parsePrice('  '), null);
  assert.equal(core.parsePrice('abc'), null);
  assert.equal(core.parsePrice('-5'), null);
  assert.equal(core.parsePrice('0'), 0);
});

test('formatPeso formats with and without centavos', () => {
  assert.equal(core.formatPeso(1234), '₱1,234');
  assert.equal(core.formatPeso(16.909), '₱16.91');
  assert.equal(core.formatPeso(0), '₱0');
  assert.equal(core.formatPeso(-25), '-₱25');
  assert.equal(core.formatPeso(null), '—');
});

test('relativeAge reads naturally', () => {
  assert.equal(core.relativeAge(NOW - 30 * 1000, NOW), 'just now');
  assert.equal(core.relativeAge(NOW - 5 * 60 * 1000, NOW), '5 min ago');
  assert.equal(core.relativeAge(NOW - 3 * 60 * 60 * 1000, NOW), '3 hr ago');
  assert.equal(core.relativeAge(NOW - core.DAY, NOW), 'yesterday');
  assert.equal(core.relativeAge(NOW - 3 * core.DAY, NOW), '3 days ago');
  assert.equal(core.relativeAge(NOW - 10 * core.DAY, NOW), '1 wk ago');
  assert.equal(core.relativeAge(NOW - 70 * core.DAY, NOW), '2 mo ago');
});

test('startOfWeek returns local Monday midnight', () => {
  const monday = new Date(2026, 10, 23, 0, 0, 0, 0).getTime();
  assert.equal(core.startOfWeek(NOW, 1), monday);
  // Sunday belongs to the week that started the previous Monday.
  const sunday = new Date(2026, 10, 29, 15, 0, 0).getTime();
  assert.equal(core.startOfWeek(sunday, 1), monday);
});

test('estimateFor prefers the latest price at the same store', () => {
  const history = [
    { name: 'Eggs', key: 'eggs', storeId: 'sm', price: 9, at: NOW - 1000 },
    { name: 'Eggs', key: 'eggs', storeId: 'pal', price: 12, at: NOW - 500 },
  ];
  const result = core.estimateFor({
    name: 'Eggs',
    storeId: 'sm',
    history,
    daItems: [],
  });
  assert.equal(result.price, 9);
  assert.equal(result.source.type, 'store');
  assert.equal(result.source.storeId, 'sm');
});

test('estimateFor falls back to the highest of the last 3 prices', () => {
  const history = [
    { name: 'Eggs', key: 'eggs', storeId: 'pal', price: 8, at: NOW - 1 },
    { name: 'Eggs', key: 'eggs', storeId: 'pal', price: 12, at: NOW - 2 },
    { name: 'Eggs', key: 'eggs', storeId: 'pal', price: 11, at: NOW - 3 },
    { name: 'Eggs', key: 'eggs', storeId: 'pal', price: 20, at: NOW - 4 },
  ];
  const result = core.estimateFor({
    name: 'Eggs',
    storeId: 'sm',
    history,
    daItems: [],
  });
  assert.equal(result.price, 12);
  assert.equal(result.source.type, 'high');
  assert.equal(result.source.count, 3);
});

test('estimateFor falls back to the top of the DA range, then blank', () => {
  const daItems = [{ name: 'Eggs (medium)', aliases: ['egg', 'itlog'], unit: 'pc', low: 7, high: 9 }];
  const da = core.estimateFor({
    name: 'itlog',
    storeId: 'sm',
    history: [],
    daItems,
  });
  assert.equal(da.price, 9);
  assert.equal(da.source.type, 'da');

  const blank = core.estimateFor({
    name: 'Something unknown',
    storeId: 'sm',
    history: [],
    daItems,
  });
  assert.equal(blank.price, null);
  assert.equal(blank.source, null);
});

test('entryPrice and totals split actual, estimated and unpriced', () => {
  const entries = [
    { checked: true, actual: 50, est: 55 },
    { checked: true, actual: null, est: 20 },
    { checked: true, actual: null, est: null },
    { checked: false, est: 30 },
    { checked: false, est: null },
  ];
  assert.equal(core.entryPrice(entries[0]), 50);
  assert.equal(core.entryPrice(entries[1]), 20);

  const totals = core.totals(entries);
  assert.equal(totals.actual, 70);
  assert.equal(totals.est, 30);
  assert.equal(totals.projected, 100);
  assert.equal(totals.unpriced, 2);
  assert.equal(totals.checkedCount, 3);
  assert.equal(totals.total, 5);
});

test('entryLinePrice and totals multiply unit price by quantity', () => {
  assert.equal(core.entryLinePrice({ checked: false, est: 9, qty: 6 }), 54);
  assert.equal(core.entryLinePrice({ checked: true, actual: 9, qty: 12 }), 108);
  assert.equal(core.entryLinePrice({ checked: false, est: null, qty: 6 }), null);
  assert.equal(core.entryLinePrice({ checked: false, est: 9 }), 9);

  const totals = core.totals([
    { checked: true, actual: 9, qty: 6 },
    { checked: false, est: 20, qty: 2 },
    { checked: false, est: 5, qty: 3 },
  ]);
  assert.equal(totals.actual, 54);
  assert.equal(totals.est, 55);
  assert.equal(totals.projected, 109);
});

test('estimateFor supports the common-staples catalog source', () => {
  const catalog = [
    {
      name: 'Hotdogs (per pack)',
      aliases: ['hotdog', 'hotdogs'],
      unit: 'pack',
      low: 120,
      high: 190,
      source: 'common',
    },
  ];
  const result = core.estimateFor({
    name: 'hotdog',
    storeId: 'sm',
    history: [],
    catalogItems: catalog,
  });
  assert.equal(result.price, 190);
  assert.equal(result.source.type, 'common');
});

test('weekTotals adds archived trips from this week only', () => {
  const weekStart = core.startOfWeek(NOW, 1);
  const trips = [
    { endedAt: weekStart + 1000, actualTotal: 100 },
    { endedAt: weekStart - 1000, actualTotal: 999 },
  ];
  const entries = [
    { checked: true, actual: 50, est: 50 },
    { checked: false, est: 25 },
  ];
  const week = core.weekTotals({
    trips,
    entries,
    weekStart,
    budget: 300,
  });
  assert.equal(week.priorActual, 100);
  assert.equal(week.spent, 150);
  assert.equal(week.projected, 175);
  assert.equal(week.left, 125);
  assert.equal(week.unpriced, 0);
});

test('weekTotals without a budget has no left value', () => {
  const week = core.weekTotals({
    trips: [],
    entries: [{ checked: false, est: 10 }],
    weekStart: core.startOfWeek(NOW, 1),
    budget: 0,
  });
  assert.equal(week.left, null);
  assert.equal(week.ratio, 0);
});

test('addHistory keeps newest first and caps the list', () => {
  let history = [];
  for (let i = 0; i < 5; i++) {
    history = core.addHistory(
      history,
      { id: 'h' + i, name: 'Rice', price: i, at: NOW + i },
      3
    );
  }
  assert.equal(history.length, 3);
  assert.deepEqual(history.map((p) => p.id), ['h4', 'h3', 'h2']);
});

test('suggest ranks same-store history first and excludes on-list keys', () => {
  const history = [
    { name: 'Eggs', key: 'eggs', storeId: 'sm', price: 9, at: NOW - 1000 },
    { name: 'Eggplant', key: 'eggplant', storeId: 'pal', price: 60, at: NOW - 2000 },
  ];
  const daItems = [{ name: 'Eggs (medium)', aliases: ['egg', 'itlog'], unit: 'pc', low: 7, high: 9 }];

  const results = core.suggest({
    query: 'eg',
    history,
    daItems,
    storeId: 'sm',
    excludeKeys: [],
    limit: 6,
    now: NOW,
  });
  assert.equal(results[0].name, 'Eggs');
  assert.equal(results[0].price, 9);

  const withoutEggs = core.suggest({
    query: 'eg',
    history,
    daItems,
    storeId: 'sm',
    excludeKeys: ['eggs'],
    limit: 6,
    now: NOW,
  });
  assert.ok(withoutEggs.every((r) => r.key !== 'eggs'));
});

test('suggest puts her history above a more literal DA alias match', () => {
  const history = [
    { name: 'Eggs', key: 'eggs', storeId: 'sm', price: 9, at: NOW - 1000 },
  ];
  const daItems = [
    { name: 'Eggs (medium)', aliases: ['egg', 'eggs', 'itlog'], unit: 'pc', low: 7, high: 9 },
  ];
  const results = core.suggest({
    query: 'egg',
    history,
    daItems,
    storeId: 'puregold',
    limit: 6,
    now: NOW,
  });
  assert.equal(results[0].name, 'Eggs');
  assert.equal(results[0].source.type, 'high');
});

test('suggest matches DA aliases such as sibuyas', () => {
  const daItems = [
    { name: 'Red onions', aliases: ['onion', 'sibuyas'], unit: 'kg', low: 120, high: 180 },
  ];
  const results = core.suggest({
    query: 'sibuyas',
    history: [],
    daItems,
    storeId: 'sm',
    limit: 6,
    now: NOW,
  });
  assert.equal(results.length, 1);
  assert.equal(results[0].name, 'Red onions');
  assert.equal(results[0].price, 180);
});

test('mealCostForEntry treats per-piece items as a calculated pack price', () => {
  // 12 eggs at ₱12 each, 12 per pack, 1 per meal -> ₱144 pack, 12 meals, ₱12/meal.
  const eggs = core.mealCostForEntry({
    unitPrice: 12,
    unit: 'pc',
    piecesPerPack: 12,
    piecesPerMeal: 1,
  });
  assert.equal(eggs.packPrice, 144);
  assert.equal(eggs.meals, 12);
  assert.equal(eggs.cost, 12);
  assert.equal(eggs.pricedPerPiece, true);

  // Two eggs per meal at ₱12 each is ₱24 per meal.
  const twoEggs = core.mealCostForEntry({
    unitPrice: 12,
    unit: 'pc',
    piecesPerPack: 12,
    piecesPerMeal: 2,
  });
  assert.equal(twoEggs.cost, 24);
});

test('mealCostForEntry lets any item choose per-piece pricing', () => {
  // Vegetables sold by piece but weighed as kg in the catalog: 10 pcs at ₱20,
  // 10 per pack, 2 per meal -> ₱200 pack, 5 meals, ₱40/meal.
  const veg = core.mealCostForEntry({
    unitPrice: 20,
    unit: 'kg',
    pricedPer: 'piece',
    piecesPerPack: 10,
    piecesPerMeal: 2,
  });
  assert.equal(veg.packPrice, 200);
  assert.equal(veg.meals, 5);
  assert.equal(veg.cost, 40);
  assert.equal(veg.pricedPer, 'piece');

  // The explicit choice can also override a per-piece unit back to pack pricing.
  const packOverride = core.mealCostForEntry({
    unitPrice: 100,
    unit: 'pc',
    pricedPer: 'pack',
    piecesPerPack: 10,
    piecesPerMeal: 2,
  });
  assert.equal(packOverride.packPrice, 100);
  assert.equal(packOverride.meals, 5);
  assert.equal(packOverride.cost, 20);
  assert.equal(packOverride.pricedPer, 'pack');
});

test('mealCostForEntry keeps the unit price for pack-priced items', () => {
  const hotdog = core.mealCostForEntry({
    unitPrice: 190,
    unit: 'pack',
    piecesPerPack: 22,
    piecesPerMeal: 2,
  });
  assert.equal(hotdog.packPrice, 190);
  assert.equal(hotdog.meals, 11);
  assert.ok(Math.abs(hotdog.cost - 17.272727) < 0.0001);
  assert.equal(hotdog.pricedPerPiece, false);
});

test('costPerMeal matches the hotdog example', () => {
  const meal = core.costPerMeal({
    packPrice: 186,
    piecesPerPack: 22,
    piecesPerMeal: 2,
  });
  assert.equal(meal.meals, 11);
  assert.ok(Math.abs(meal.cost - 16.9090909) < 0.0001);
  assert.equal(core.costPerMeal({ packPrice: 186, piecesPerPack: 0, piecesPerMeal: 2 }), null);
});

test('isStale flags timestamps older than 30 days by default', () => {
  assert.equal(core.isStale(null, NOW), false);
  assert.equal(core.isStale(NOW - 29 * core.DAY, NOW), false);
  assert.equal(core.isStale(NOW - 30 * core.DAY, NOW), true);
  assert.equal(core.isStale(NOW - 10 * core.DAY, NOW, 7), true);
});

test('frequentSuggestions ranks frequent same-store items and excludes on-list keys', () => {
  const history = [
    { name: 'Eggs', key: 'eggs', storeId: 'sm', price: 10, at: NOW - 2 * core.DAY },
    { name: 'Eggs', key: 'eggs', storeId: 'sm', price: 9, at: NOW - 9 * core.DAY },
    { name: 'Rice', key: 'rice', storeId: 'pal', price: 58, at: NOW - 1 * core.DAY },
    { name: 'Milk', key: 'milk', storeId: 'sm', price: 45, at: NOW - 3 * core.DAY },
  ];

  const results = core.frequentSuggestions({
    history,
    storeId: 'sm',
    excludeKeys: ['milk'],
    limit: 5,
    now: NOW,
  });
  assert.deepEqual(
    results.map((r) => r.key),
    ['eggs', 'rice']
  );
  assert.equal(results[0].price, 10);
  assert.equal(results[0].source.type, 'store');
});

test('parsePrice and formatPeso keep extra decimals for per-gram prices', () => {
  assert.equal(core.parsePrice('0.099', 3), 0.099);
  assert.equal(core.parsePrice('0.099'), 0.1);
  assert.equal(core.formatPeso(0.099, 3), '₱0.099');
  assert.equal(core.formatPeso(0.099), '₱0.10');
  assert.equal(core.formatPeso(0.11, 3), '₱0.11');
});

test('weight helpers support per-100g pricing', () => {
  assert.equal(core.weightGramsPerUnit('100g'), 100);
  assert.equal(core.isWeightUnit('100g'), true);

  // ₱120/kg is ₱12 per 100 g, and back.
  assert.equal(core.convertPriceUnit(120, 'kg', '100g'), 12);
  assert.equal(core.convertPriceUnit(12, '100g', 'kg'), 120);

  // 0.5 kg is five 100 g units.
  assert.equal(core.convertQtyUnit(0.5, 'kg', '100g'), 5);
  assert.equal(core.convertQtyUnit(5, '100g', 'kg'), 0.5);
});

test('weight helpers detect units and convert kg <-> grams', () => {
  assert.equal(core.isWeightUnit('kg'), true);
  assert.equal(core.isWeightUnit('grams'), true);
  assert.equal(core.isWeightUnit('pc'), false);
  assert.equal(core.isWeightUnit(null), false);

  // ₱110 per kg is ₱0.11 per gram, and back.
  assert.equal(core.convertPriceUnit(110, 'kg', 'g'), 0.11);
  assert.equal(core.convertPriceUnit(0.11, 'g', 'kg'), 110);
  assert.equal(core.convertPriceUnit(99, 'kg', 'g'), 0.099);
  assert.equal(core.convertPriceUnit(0.099, 'g', 'kg'), 99);

  // 1 kg is 1,000 g; 500 g is 0.5 kg.
  assert.equal(core.convertQtyUnit(1, 'kg', 'g'), 1000);
  assert.equal(core.convertQtyUnit(500, 'g', 'kg'), 0.5);
  assert.equal(core.convertQtyUnit(250, 'g', 'g'), 250);
});

test('unitBasisFor and estimateFor isolate per-piece and weight history', () => {
  assert.equal(core.unitBasisFor('kg', null), 'weight');
  assert.equal(core.unitBasisFor('kg', 'g'), 'weight');
  assert.equal(core.unitBasisFor('kg', 'pc'), 'pc');
  assert.equal(core.unitBasisFor('pc', null), 'pc');
  assert.equal(core.unitBasisFor('pack', null), null);

  const daItems = [
    { name: 'Bananas (lakatan)', aliases: ['banana', 'bananas'], unit: 'kg', low: 60, high: 90 },
  ];
  const history = [
    { name: 'Bananas (lakatan)', key: 'bananas lakatan', storeId: 'sm', price: 12, unitBasis: 'pc', at: NOW - 1000 },
    { name: 'Bananas (lakatan)', key: 'bananas lakatan', storeId: 'sm', price: 85, unitBasis: 'weight', at: NOW - 2000 },
  ];

  // Weight lookup gets ₱85/kg, ignoring the newer ₱12/pc entry.
  const weightEst = core.estimateFor({
    name: 'Bananas (lakatan)',
    storeId: 'sm',
    history,
    catalogItems: daItems,
    unitBasis: 'weight',
  });
  assert.equal(weightEst.price, 85);
  assert.equal(weightEst.source.type, 'store');

  // Piece lookup gets ₱12/pc, ignoring the ₱85/kg entry.
  const pieceEst = core.estimateFor({
    name: 'Bananas (lakatan)',
    storeId: 'sm',
    history,
    catalogItems: daItems,
    unitBasis: 'pc',
  });
  assert.equal(pieceEst.price, 12);
  assert.equal(pieceEst.source.type, 'store');

  // Without piece history, switching a weight item to pc does not fall back to the ₱90/kg DA price.
  const noPieceHistory = core.estimateFor({
    name: 'banana',
    storeId: 'sm',
    history: [],
    catalogItems: daItems,
    unitBasis: 'pc',
  });
  assert.equal(noPieceHistory.price, null);
  assert.equal(noPieceHistory.source, null);
});

test('estimateFor does not reuse a pack price for a piece or weight basis', () => {
  const packItems = [
    { name: 'Hotdogs (per pack)', aliases: ['hotdog'], unit: 'pack', price: 190 },
  ];

  // A plain lookup still returns the pack price.
  assert.equal(
    core.estimateFor({ name: 'hotdog', catalogItems: packItems }).price,
    190
  );

  // Asking for per-piece or per-kg must not reinterpret the pack price.
  assert.equal(
    core.estimateFor({ name: 'hotdog', catalogItems: packItems, unitBasis: 'pc' }).price,
    null
  );
  assert.equal(
    core.estimateFor({ name: 'hotdog', catalogItems: packItems, unitBasis: 'weight' }).price,
    null
  );

  // Same rule when the basis comes from unit/priceUnit instead of unitBasis.
  assert.equal(
    core.estimateFor({ name: 'hotdog', catalogItems: packItems, priceUnit: 'pc' }).price,
    null
  );
  assert.equal(
    core.estimateFor({ name: 'hotdog', catalogItems: packItems, unit: 'kg' }).price,
    null
  );
});

test('estimateFor keeps pack and per-piece history separate', () => {
  const packItems = [
    { name: 'Hotdogs (per pack)', aliases: ['hotdog'], unit: 'pack', price: 190 },
  ];
  const history = [
    { name: 'hotdog', key: 'hotdog', storeId: 'sm', price: 9, unitBasis: 'pc', at: NOW - 1000 },
    { name: 'hotdog', key: 'hotdog', storeId: 'sm', price: 180, unitBasis: null, at: NOW - 2000 },
  ];

  // The pack lookup ignores the newer per-piece point.
  assert.equal(
    core.estimateFor({
      name: 'hotdog',
      storeId: 'sm',
      history,
      catalogItems: packItems,
      unitBasis: 'base',
    }).price,
    180
  );

  // The piece lookup ignores the pack point.
  assert.equal(
    core.estimateFor({
      name: 'hotdog',
      storeId: 'sm',
      history,
      catalogItems: packItems,
      unitBasis: 'pc',
    }).price,
    9
  );

  // A plain lookup (autocomplete) still prefers the most recent point.
  assert.equal(
    core.estimateFor({
      name: 'hotdog',
      storeId: 'sm',
      history,
      catalogItems: packItems,
    }).price,
    9
  );
});

test('suggest previews the catalog basis when no unit hint is typed', () => {
  const packItems = [
    { name: 'Hotdogs (per pack)', aliases: ['hotdog'], unit: 'pack', price: 190 },
  ];
  const history = [
    { name: 'hotdog', key: 'hotdog', storeId: 'sm', price: 9, unitBasis: 'pc', at: NOW - 1000 },
    { name: 'hotdog', key: 'hotdog', storeId: 'sm', price: 180, unitBasis: null, at: NOW - 2000 },
  ];

  // No hint: preview the catalog pack price, not the newer per-piece point.
  const plain = core.suggest({
    query: 'hotdog',
    history,
    daItems: packItems,
    storeId: 'sm',
    now: NOW,
  });
  assert.equal(plain[0].price, 180);

  // An explicit per-piece hint previews the per-piece price.
  const piece = core.suggest({
    query: 'hotdog',
    history,
    daItems: packItems,
    storeId: 'sm',
    now: NOW,
    unitBasis: 'pc',
  });
  assert.equal(piece[0].price, 9);
});

test('parseQuickAdd extracts piece hints and counts without breaking product names', () => {
  // piece hints
  let r = core.parseQuickAdd('banana pc');
  assert.equal(r.name, 'banana'); assert.equal(r.qty, 1); assert.equal(r.priceUnit, 'pc'); assert.equal(r.pieceHint, true);

  r = core.parseQuickAdd('bananas (pcs)');
  assert.equal(r.name, 'bananas'); assert.equal(r.qty, 1); assert.equal(r.pieceHint, true);

  r = core.parseQuickAdd('3 bananas');
  assert.equal(r.name, 'bananas'); assert.equal(r.qty, 3); assert.equal(r.pieceHint, true);

  r = core.parseQuickAdd('4x banana');
  assert.equal(r.name, 'banana'); assert.equal(r.qty, 4); assert.equal(r.pieceHint, true);

  r = core.parseQuickAdd('5 pcs tomatoes');
  assert.equal(r.name, 'tomatoes'); assert.equal(r.qty, 5); assert.equal(r.pieceHint, true); assert.equal(r.explicitPiece, true);

  // hyphenated product name should NOT be treated as a leading count
  r = core.parseQuickAdd('3-in-1 coffee');
  assert.equal(r.name, '3-in-1 coffee'); assert.equal(r.qty, 1); assert.equal(r.pieceHint, false);

  // weight hint should not trip piece-count detection
  r = core.parseQuickAdd('2 kg rice');
  assert.equal(r.name, 'rice'); assert.equal(r.weightHint, 'kg');
});

test('produce switched to pc calculates integer piece line totals', () => {
  const entries = [
    { name: 'Bananas (lakatan)', unit: 'kg', priceUnit: 'pc', qty: 3, est: 12, checked: false },
    { name: 'Tomatoes', unit: 'kg', priceUnit: 'kg', qty: 0.5, est: 70, checked: true, actual: 60 },
  ];
  assert.equal(core.entryLinePrice(entries[0]), 36);
  assert.equal(core.entryLinePrice(entries[1]), 30);
  const t = core.totals(entries);
  assert.equal(t.actual, 30);
  assert.equal(t.est, 36);
  assert.equal(t.projected, 66);
});
