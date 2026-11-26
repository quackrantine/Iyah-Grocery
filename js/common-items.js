/*
 * Bundled common-item estimates for packaged goods and student/budget staples.
 *
 * These are rough NCR supermarket baselines, not live prices and not brand-specific.
 * They exist so a fresh install has useful autocomplete beyond raw DA goods. Every
 * one is labeled "Typical price · NCR" in the app.
 *
 * To update: edit by hand, bump CACHE_VERSION in sw.js, and reload twice.
 */
(function () {
  'use strict';

  function item(name, aliases, unit, low, high) {
    return { name: name, aliases: aliases, unit: unit, low: low, high: high, source: 'common' };
  }

  window.COMMON_ITEMS = {
    label: 'Typical NCR supermarket price',
    note: 'Bundled starter estimates, not live or store-specific.',
    updated: null,
    items: [
      // Packaged meals and canned goods
      item('Hotdogs (per pack)', ['hotdog', 'hotdogs', 'sausage', 'sausages'], 'pack', 120, 190),
      item('Canned corned beef', ['corned beef', 'corned'], 'can', 45, 80),
      item('Canned sardines', ['sardines', 'sardine'], 'can', 25, 42),
      item('Canned tuna', ['tuna', 'tuna flakes'], 'can', 40, 70),
      item('Canned beans', ['canned beans', 'baked beans'], 'can', 30, 50),
      item('Canned corn', ['canned corn', 'corn kernels'], 'can', 35, 55),
      item('Canned pineapple', ['canned pineapple', 'pineapple chunks'], 'can', 45, 75),
      item('Instant noodles', ['noodles', 'instant noodles', 'ramen'], 'pack', 15, 28),
      item('Pancit canton', ['pancit canton', 'canton', 'stir fried noodles'], 'pack', 18, 32),
      item('Pasta (spaghetti)', ['pasta', 'spaghetti', 'spaghetti pasta'], 'pack', 35, 60),
      item('Spaghetti sauce', ['spaghetti sauce', 'pasta sauce'], 'pack', 35, 65),

      // Bakery, spreads, condiments
      item('Bread loaf', ['bread', 'loaf', 'sliced bread'], 'loaf', 55, 95),
      item('Pandesal', ['pandesal', 'bread roll'], 'pc', 4, 8),
      item('Peanut butter', ['peanut butter'], 'jar', 60, 120),
      item('Sandwich spread', ['sandwich spread', 'mayo spread'], 'jar', 55, 100),
      item('Mayonnaise', ['mayonnaise', 'mayo'], 'jar', 60, 110),
      item('Ketchup', ['ketchup', 'catsup'], 'bottle', 45, 80),
      item('Soy sauce', ['soy sauce', 'toyo'], 'bottle', 25, 50),
      item('Vinegar', ['vinegar', 'suka'], 'bottle', 20, 40),
      item('Oyster sauce', ['oyster sauce'], 'bottle', 40, 75),
      item('Fish sauce', ['fish sauce', 'patis'], 'bottle', 30, 55),

      // Dairy and drinks
      item('Evaporated milk', ['evaporated milk', 'evap'], 'can', 35, 55),
      item('Condensed milk', ['condensed milk', 'condensada'], 'can', 40, 65),
      item('Powdered milk', ['powdered milk', 'milk powder'], 'pack', 90, 170),
      item('3-in-1 coffee', ['coffee', '3 in 1 coffee', 'coffee sachet'], 'sachet', 8, 13),
      item('Instant coffee', ['instant coffee', 'coffee jar'], 'jar', 90, 170),
      item('Chocolate drink mix', ['milo', 'chocolate drink', 'cocoa'], 'pack', 90, 160),
      item('Juice powder', ['juice', 'juice powder', 'powdered juice'], 'sachet', 10, 18),
      item('Soft drinks', ['soda', 'soft drinks', 'coke', 'cola'], 'bottle', 65, 100),
      item('Bottled water', ['water', 'bottled water'], 'bottle', 15, 28),

      // Snacks and quick food
      item('Biscuits', ['biscuits', 'biscuit', 'cookies'], 'pack', 20, 45),
      item('Crackers', ['crackers', 'cracker'], 'pack', 20, 40),
      item('Chips', ['chips', 'snack', 'crisps'], 'pack', 15, 35),
      item('Chocolate bar', ['chocolate', 'chocolate bar', 'candy'], 'bar', 25, 55),
      item('Peanuts', ['peanuts', 'nuts'], 'pack', 20, 40),
      item('Instant oatmeal', ['oatmeal', 'instant oatmeal'], 'pack', 60, 110),
      item('Cereal', ['cereal', 'corn flakes'], 'box', 120, 230),

      // Frozen and meat counter
      item('Longganisa', ['longganisa', 'sausage'], 'pack', 90, 160),
      item('Tocino', ['tocino'], 'pack', 90, 160),
      item('Ham', ['ham', 'ham slices'], 'pack', 80, 150),
      item('Chicken nuggets', ['nuggets', 'chicken nuggets'], 'pack', 120, 210),
      item('Frozen siomai', ['siomai', 'shumai'], 'pack', 90, 160),
      item('Ice cream', ['ice cream'], 'tub', 90, 190),

      // Pantry basics
      item('Flour', ['flour', 'all purpose flour'], 'kg', 55, 80),
      item('Cornstarch', ['cornstarch'], 'pack', 25, 45),
      item('Breading mix', ['breading mix', 'bread crumbs'], 'pack', 25, 45),

      // Basic toiletries and household
      item('Bath soap', ['soap', 'bath soap'], 'bar', 35, 70),
      item('Shampoo sachet', ['shampoo', 'shampoo sachet'], 'sachet', 7, 13),
      item('Shampoo bottle', ['shampoo bottle'], 'bottle', 90, 190),
      item('Toothpaste', ['toothpaste'], 'tube', 45, 95),
      item('Toothbrush', ['toothbrush'], 'pc', 25, 65),
      item('Laundry detergent sachet', ['detergent', 'laundry detergent', 'laundry powder'], 'sachet', 8, 16),
      item('Laundry detergent (kg)', ['detergent powder'], 'kg', 90, 170),
      item('Fabric conditioner', ['fabric conditioner', 'downy'], 'sachet', 8, 16),
      item('Dishwashing liquid', ['dishwashing liquid', 'dish soap'], 'bottle', 45, 90),
      item('Dishwashing paste', ['dishwashing paste'], 'tub', 35, 65),
      item('Toilet paper', ['toilet paper', 'tissue roll', 'tp'], 'roll', 12, 28),
      item('Facial tissue', ['tissue', 'facial tissue'], 'pack', 25, 55),
      item('Sanitary pads', ['sanitary pads', 'pads', 'napkin'], 'pack', 35, 75),
      item('Alcohol', ['alcohol', 'rubbing alcohol'], 'bottle', 45, 90),
      item('Hand sanitizer', ['sanitizer', 'hand sanitizer'], 'bottle', 45, 95),
      item('Deodorant', ['deodorant', 'antiperspirant'], 'pc', 60, 130),
      item('Dish sponge', ['sponge', 'dish sponge'], 'pc', 10, 25),
      item('Garbage bags', ['garbage bags', 'trash bags'], 'pack', 35, 75),
    ],
  };
})();
