/*
 * Bundled common-item estimates for packaged goods and student/budget staples.
 *
 * These are rough NCR supermarket baselines, not live prices and not brand-specific.
 * They exist so a fresh install has useful autocomplete beyond raw DA goods. Every
 * one is labeled "Rough estimate" in the app. Pack sizes appear in suggestions when
 * present.
 *
 * To update: edit by hand, bump CACHE_VERSION in sw.js, and reload twice.
 */
(function () {
  'use strict';

  function item(name, aliases, unit, low, high, packSize) {
    return {
      name: name,
      aliases: aliases,
      unit: unit,
      low: low,
      high: high,
      packSize: packSize || null,
      source: 'common',
    };
  }

  window.COMMON_ITEMS = {
    label: 'Rough estimate',
    note: 'Bundled starter estimates, not live or store-specific.',
    updated: null,
    items: [
      // Packaged meals and canned goods
      item('Hotdogs', ['hotdog', 'hotdogs', 'sausage', 'sausages'], 'pack', 120, 190, '500g'),
      item('Canned corned beef', ['corned beef', 'corned'], 'can', 45, 80, '150g'),
      item('Canned sardines', ['sardines', 'sardine'], 'can', 25, 42, '155g'),
      item('Canned tuna', ['tuna', 'tuna flakes'], 'can', 40, 70, '155g'),
      item('Canned beans', ['canned beans', 'baked beans'], 'can', 30, 50, '400g'),
      item('Canned corn', ['canned corn', 'corn kernels'], 'can', 35, 55, '400g'),
      item('Canned pineapple', ['canned pineapple', 'pineapple chunks'], 'can', 45, 75, '432g'),
      item('Instant noodles', ['noodles', 'instant noodles', 'ramen'], 'pack', 15, 28, '55g'),
      item('Pancit canton', ['pancit canton', 'canton', 'stir fried noodles'], 'pack', 18, 32, '60g'),
      item('Pasta (spaghetti)', ['pasta', 'spaghetti', 'spaghetti pasta'], 'pack', 35, 60, '500g'),
      item('Spaghetti sauce', ['spaghetti sauce', 'pasta sauce'], 'pack', 35, 65, '250g'),

      // Bakery, spreads, condiments
      item('Bread loaf', ['bread', 'loaf', 'sliced bread'], 'loaf', 55, 95, '400g'),
      item('Pandesal', ['pandesal', 'bread roll'], 'pc', 4, 8, '1 pc'),
      item('Peanut butter', ['peanut butter'], 'jar', 60, 120, '300g'),
      item('Sandwich spread', ['sandwich spread', 'mayo spread'], 'jar', 55, 100, '220g'),
      item('Mayonnaise', ['mayonnaise', 'mayo'], 'jar', 60, 110, '220g'),
      item('Ketchup', ['ketchup', 'catsup'], 'bottle', 45, 80, '320g'),
      item('Soy sauce', ['soy sauce', 'toyo'], 'bottle', 25, 50, '385ml'),
      item('Vinegar', ['vinegar', 'suka'], 'bottle', 20, 40, '385ml'),
      item('Oyster sauce', ['oyster sauce'], 'bottle', 40, 75, '255g'),
      item('Fish sauce', ['fish sauce', 'patis'], 'bottle', 30, 55, '385ml'),

      // Dairy and drinks
      item('Evaporated milk', ['evaporated milk', 'evap'], 'can', 35, 55, '370ml'),
      item('Condensed milk', ['condensed milk', 'condensada'], 'can', 40, 65, '300ml'),
      item('Powdered milk', ['powdered milk', 'milk powder'], 'pack', 90, 170, '300g'),
      item('3-in-1 coffee', ['coffee', '3 in 1 coffee', 'coffee sachet'], 'sachet', 8, 13, '20g sachet'),
      item('Instant coffee', ['instant coffee', 'coffee jar'], 'jar', 90, 170, '100g'),
      item('Chocolate drink mix', ['milo', 'chocolate drink', 'cocoa'], 'pack', 90, 160, '300g'),
      item('Juice powder', ['juice', 'juice powder', 'powdered juice'], 'sachet', 10, 18, '25g sachet'),
      item('Soft drinks', ['soda', 'soft drinks', 'coke', 'cola'], 'bottle', 65, 100, '1.5L'),
      item('Bottled water', ['water', 'bottled water'], 'bottle', 15, 28, '500ml'),

      // Snacks and quick food
      item('Biscuits', ['biscuits', 'biscuit', 'cookies'], 'pack', 20, 45, '1 pack'),
      item('Crackers', ['crackers', 'cracker'], 'pack', 20, 40, '1 pack'),
      item('Chips', ['chips', 'snack', 'crisps'], 'pack', 15, 35, '1 pack'),
      item('Chocolate bar', ['chocolate', 'chocolate bar', 'candy'], 'bar', 25, 55, '1 bar'),
      item('Peanuts', ['peanuts', 'nuts'], 'pack', 20, 40, '1 pack'),
      item('Instant oatmeal', ['oatmeal', 'instant oatmeal'], 'pack', 60, 110, '1 pack'),
      item('Cereal', ['cereal', 'corn flakes'], 'box', 120, 230, '300g'),

      // Frozen and meat counter
      item('Longganisa', ['longganisa', 'sausage'], 'pack', 90, 160, '500g'),
      item('Tocino', ['tocino'], 'pack', 90, 160, '500g'),
      item('Ham', ['ham', 'ham slices'], 'pack', 80, 150, '250g'),
      item('Chicken nuggets', ['nuggets', 'chicken nuggets'], 'pack', 120, 210, '500g'),
      item('Frozen siomai', ['siomai', 'shumai'], 'pack', 90, 160, '12 pcs'),
      item('Ice cream', ['ice cream'], 'tub', 90, 190, '1.5L'),

      // Pantry basics
      item('Flour', ['flour', 'all purpose flour'], 'kg', 55, 80, '1 kg'),
      item('Cornstarch', ['cornstarch'], 'pack', 25, 45, '200g'),
      item('Breading mix', ['breading mix', 'bread crumbs'], 'pack', 25, 45, '200g'),

      // Basic toiletries and household
      item('Bath soap', ['soap', 'bath soap'], 'bar', 35, 70, '135g'),
      item('Shampoo sachet', ['shampoo', 'shampoo sachet'], 'sachet', 7, 13, '1 sachet'),
      item('Shampoo bottle', ['shampoo bottle'], 'bottle', 90, 190, '200ml'),
      item('Toothpaste', ['toothpaste'], 'tube', 45, 95, '100g'),
      item('Toothbrush', ['toothbrush'], 'pc', 25, 65, '1 pc'),
      item('Laundry detergent sachet', ['detergent', 'laundry detergent', 'laundry powder'], 'sachet', 8, 16, '1 sachet'),
      item('Laundry detergent powder', ['detergent powder', 'laundry detergent', 'laundry powder'], 'kg', 90, 170, '1 kg'),
      item('Fabric conditioner', ['fabric conditioner', 'downy'], 'sachet', 8, 16, '1 sachet'),
      item('Dishwashing liquid', ['dishwashing liquid', 'dish soap'], 'bottle', 45, 90, '500ml'),
      item('Dishwashing paste', ['dishwashing paste'], 'tub', 35, 65, '400g'),
      item('Toilet paper', ['toilet paper', 'tissue roll', 'tp'], 'roll', 12, 28, '1 roll'),
      item('Facial tissue', ['tissue', 'facial tissue'], 'pack', 25, 55, '1 pack'),
      item('Sanitary pads', ['sanitary pads', 'pads', 'napkin'], 'pack', 35, 75, '8 pcs'),
      item('Alcohol', ['alcohol', 'rubbing alcohol'], 'bottle', 45, 90, '500ml'),
      item('Hand sanitizer', ['sanitizer', 'hand sanitizer'], 'bottle', 45, 95, '250ml'),
      item('Deodorant', ['deodorant', 'antiperspirant'], 'pc', 60, 130, '1 pc'),
      item('Dish sponge', ['sponge', 'dish sponge'], 'pc', 10, 25, '1 pc'),
      item('Garbage bags', ['garbage bags', 'trash bags'], 'pack', 35, 75, '1 pack'),
    ],
  };
})();
