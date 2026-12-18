/*
 * Grocery Budget App — pure logic
 * UMD: usable as a browser global (GroceryCore) and from Node tests.
 * No DOM, no localStorage, no network here.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GroceryCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DAY = 86400000;
  const STALE_DAYS = 30;

  const KEEP_SINGULAR = new Set([
    'bigas',
    'gatas',
    'sibuyas',
    'lanzones',
    'mais',
    'patis',
  ]);
  const IRREGULAR_PLURALS = {
    cookies: 'cookie',
    brownies: 'brownie',
    smoothies: 'smoothie',
    veggies: 'veggie',
    pies: 'pie',
  };

  /** Strip common English simple plurals so "Hotdogs"/"hotdog" match. */
  function singularWord(word) {
    if (!word || word.length <= 3) return word;
    if (IRREGULAR_PLURALS[word]) return IRREGULAR_PLURALS[word];
    if (KEEP_SINGULAR.has(word)) return word;
    if (/[^aeiou]ies$/.test(word)) return word.slice(0, -3) + 'y';
    if (/(?:ches|shes|sses|xes|zes)$/.test(word)) return word.slice(0, -2);
    if (/oes$/.test(word)) {
      if (word === 'shoes' || word === 'toes') return word.slice(0, -1);
      return word.slice(0, -2);
    }
    if (/ss$/.test(word) || /us$/.test(word) || /is$/.test(word)) return word;
    if (/s$/.test(word)) return word.slice(0, -1);
    return word;
  }

  /** Lowercase, strip accents/punctuation so "Pork  Kasim" === "pork kasim". */
  function norm(value) {
    return String(value == null ? '' : value)
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  /**
   * Matching key: ignores case, accents, punctuation, extra spaces and simple
   * plurals. "Hotdog", "hotdogs" and "HOTDOG " all resolve to "hotdog".
   */
  function keyOf(name) {
    const base = norm(name);
    if (!base) return '';
    return base
      .split(' ')
      .filter(Boolean)
      .map(singularWord)
      .join(' ');
  }

  const UNIT_SUFFIX =
    /\(\s*(?:per\s+)?(?:pc|pcs|pieces?|each|packs?|kg|kilos?|kilograms?|g|grams?|100\s*g|ml|l|liters?|litres?|cans?|bottles?|jars?|loaf|loaves|boxes?|bars?|rolls?|tubs?|sachets?|bundles?|trays?|dozen)\s*\)\s*$/i;

  /**
   * Plain display name: trim/collapse spaces and remove unit suffixes such as
   * "(per pack)" or "(kg)". Descriptive parentheses like "(lakatan)" stay.
   */
  function plainName(raw) {
    let s = String(raw == null ? '' : raw).trim().replace(/\s+/g, ' ');
    let prev;
    do {
      prev = s;
      s = s.replace(UNIT_SUFFIX, '').trim();
    } while (s !== prev);
    return s;
  }

  function catalogSourceLabel() {
    return 'Rough estimate';
  }

  function formatDate(ts) {
    if (!ts) return '';
    return new Date(ts).toLocaleDateString('en-PH', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  function suggestionMetaText(item, now) {
    const source = item && item.source;
    let text;
    if (!source) text = 'no price yet';
    else if (source.type === 'store') {
      text = 'Last paid' + (source.at ? ' · ' + formatDate(source.at) : '');
    } else if (source.type === 'high') {
      text =
        (source.count === 1 ? 'your last price' : 'your high of ' + (source.count || 3)) +
        (source.at ? ' · ' + relativeAge(source.at, now) : '');
    } else if (source.type === 'da' || source.type === 'common') {
      text = catalogSourceLabel(source.type);
    } else {
      text = 'price set';
    }
    if (item && item.packSize) text += ' · ' + item.packSize;
    return text;
  }

  /*
   * Item categories are keyword-based so icons work offline with no per-item
   * data. Order matters: more specific categories (canned goods, noodles, fish
   * sauce, peanut butter) must be checked before broader ones (fish, dairy,
   * vegetables, snacks).
   */
  const ITEM_CATEGORY_RULES = [
    [
      'household',
      /(^| )(soap|shampoo|conditioner|toothpaste|tooth paste|toothbrush|tooth brush|detergent|dishwash|dish wash|dishwashing|tissue|toilet paper|alcohol|sanitizer|deodorant|lotion|sanitary pad|pads|diaper|bleach|sponge|garbage|trash bag|laundry|fabric conditioner)( |$)/,
    ],
    [
      'canned',
      /(^| )(can|canned|sardine|sardines|tin|tinned|corned|corned beef|spam|maling|luncheon meat)( |$)/,
    ],
    [
      'condiments',
      /(^| )(sauce|sauces|ketchup|mayo|mayonnaise|vinegar|soy|soy sauce|oyster sauce|fish sauce|patis|toyo|suka|seasoning|salt|sugar|oil|cooking oil|peanut butter|sandwich spread|spread|jam|jelly|flour|cornstarch|breading mix|bread crumb|bread crumbs|black pepper|peppercorn|magic sarap|bouillon|broth cube)( |$)/,
    ],
    [
      'hotdog',
      /(^| )(hot ?dog|hotdogs|sausage|sausages|longganisa|longanisa|tocino|ham|bacon|nugget|nuggets|siomai|meatball|meatballs|deli|processed meat)( |$)/,
    ],
    [
      'fish',
      /(^| )(fish|tilapia|bangus|milkfish|galunggong|tamban|squid|pusit|shrimp|hipon|crab|alimango|mussel|tahong|clam|halaan|dilis|tuyo|salmon|mackerel|tuna|tanigue|lapu lapu)( |$)/,
    ],
    [
      'meat',
      /(^| )(pork|beef|chicken|meat|kasim|liempo|brisket|ribs|rib|steak|liver|atay|baboy|baka|manok|ground pork|ground beef|drumstick|thigh|wing|wings|breast)( |$)/,
    ],
    [
      'noodles',
      /(^| )(noodle|noodles|pancit|canton|mami|pasta|spaghetti|macaroni|bihon|misua|sotanghon|lomi|ramen|vermicelli)( |$)/,
    ],
    [
      'bread',
      /(^| )(bread|pandesal|loaf|bun|buns|roll|rolls|toast|bagel|muffin|croissant|tortilla|pita)( |$)/,
    ],
    [
      'vegetables',
      /(^| )(tomato|tomatoes|onion|onions|garlic|ginger|potato|potatoes|carrot|carrots|cabbage|pechay|kangkong|eggplant|talong|squash|kalabasa|string bean|string beans|bean|beans|munggo|monggo|sitaw|okra|ampalaya|bitter gourd|gourd|lettuce|celery|broccoli|cauliflower|cucumber|pipino|radish|labanos|beet|spinach|malunggay|saluyot|chili|chilli|bell pepper|corn|mushroom|kabute|leek|shallot|sibuyas|bawang|luya)( |$)/,
    ],
    [
      'snacks',
      /(^| )(snack|snacks|chip|chips|crisp|crisps|candy|candies|cookie|cookies|biscuit|biscuits|cracker|crackers|peanut|peanuts|nut|nuts|cashew|almond|pili|ice cream|icecream|cereal|oatmeal|granola|popcorn|pretzel|chocolate bar|choco bar|wafer|wafers|marshmallow|gummy|gummies)( |$)/,
    ],
    [
      'drinks',
      /(^| )(drink|drinks|soft drink|soft drinks|soda|juice|coffee|tea|milk tea|milkshake|smoothie|water|bottled water|sparkling water|chocolate drink|choco drink|energy drink|sports drink|lemonade|iced tea|beverage|milo|nescafe)( |$)/,
    ],
    [
      'fruit',
      /(^| )(fruit|fruits|apple|apples|banana|bananas|lakatan|mango|mangoes|mangga|calamansi|orange|oranges|dalandan|ponkan|papaya|watermelon|melon|grapes|grape|avocado|abokado|pineapple|pinya|lemon|pear|peach|plum|cherry|cherries|strawberry|strawberries|blueberry|blueberries|dragon fruit|langka|jackfruit|durian|rambutan|lanzones|santol|lychee|kiwi|fruit salad)( |$)/,
    ],
    [
      'dairy',
      /(^| )(milk|evaporated milk|condensed milk|powdered milk|cheese|butter|margarine|yogurt|yoghurt|cream|sour cream|all purpose cream|kesong puti|dairy|creamer)( |$)/,
    ],
    [
      'rice',
      /(^| )(rice|bigas|kanin|malagkit|glutinous rice|brown rice|jasmine rice|well milled rice|regular milled rice)( |$)/,
    ],
    ['eggs', /(^| )eggs?( |$)|itlog/],
  ];

  /**
   * Map an item name to one of the icon categories, or null when nothing
   * matches (the UI then shows a colored letter circle).
   */
  function itemCategory(name) {
    const key = keyOf(name);
    if (!key) return null;
    for (let i = 0; i < ITEM_CATEGORY_RULES.length; i += 1) {
      if (ITEM_CATEGORY_RULES[i][1].test(key)) return ITEM_CATEGORY_RULES[i][0];
    }
    return null;
  }

  /** First letter/digit for the fallback circle; "?" when there is none. */
  function fallbackLetter(name) {
    const text = String(name == null ? '' : name).trim();
    for (let i = 0; i < text.length; i += 1) {
      const ch = text.charAt(i);
      if (/[a-z0-9]/i.test(ch)) return ch.toUpperCase();
    }
    return '?';
  }

  /** Stable palette slot (0-5) for the colored fallback circle. */
  function fallbackColorIndex(name, paletteSize) {
    const key = keyOf(name);
    const size = Math.max(1, Math.floor(Number(paletteSize) || 6));
    let hash = 0;
    for (let i = 0; i < key.length; i += 1) {
      hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
    }
    return hash % size;
  }

  /**
   * "₱45" / "45.50" / "1,200" / "" -> number or null.
   * `maxDecimals` defaults to 2; per-gram prices can pass 3.
   */
  function parsePrice(raw, maxDecimals) {
    if (raw == null) return null;
    let s = String(raw).trim();
    if (!s) return null;
    s = s.replace(/[₱\s]/g, '');
    if (!s) return null;
    const hasComma = s.includes(',');
    const hasDot = s.includes('.');
    if (hasComma && hasDot) {
      s = s.replace(/,/g, '');
    } else if (hasComma) {
      const parts = s.split(',');
      if (parts.length === 2 && parts[1].length > 0 && parts[1].length <= 2) {
        s = parts.join('.');
      } else {
        s = parts.join('');
      }
    }
    if (!/^-?\d*\.?\d+$/.test(s)) return null;
    const n = Number(s);
    if (!isFinite(n) || n < 0) return null;
    const places = maxDecimals == null ? 2 : Math.max(0, Math.min(6, maxDecimals));
    const factor = Math.pow(10, places);
    return Math.round(n * factor) / factor;
  }

  /**
   * Display money: ₱1,234 or ₱16.90.
   * `maxDecimals` defaults to 2; per-gram prices can pass 3.
   */
  function formatPeso(n, maxDecimals) {
    if (n == null || !isFinite(n)) return '—';
    const max = maxDecimals == null ? 2 : Math.max(0, Math.min(6, maxDecimals));
    const factor = Math.pow(10, max);
    const rounded = Math.round(Number(n) * factor) / factor;
    const hasCents = Math.abs(rounded % 1) > 0.0001;
    const sign = rounded < 0 ? '-' : '';
    return (
      sign +
      '₱' +
      Math.abs(rounded).toLocaleString('en-PH', {
        minimumFractionDigits: hasCents ? Math.min(2, max) : 0,
        maximumFractionDigits: max,
      })
    );
  }

  function relativeAge(at, now) {
    if (!at) return '';
    const current = now == null ? Date.now() : now;
    const diff = Math.max(0, current - at);
    if (diff < 60 * 1000) return 'just now';
    if (diff < 60 * 60 * 1000) return Math.floor(diff / (60 * 1000)) + ' min ago';
    if (diff < DAY) return Math.floor(diff / (60 * 60 * 1000)) + ' hr ago';
    const days = Math.floor(diff / DAY);
    if (days === 1) return 'yesterday';
    if (days < 7) return days + ' days ago';
    if (days < 30) return Math.floor(days / 7) + ' wk ago';
    if (days < 365) return Math.floor(days / 30) + ' mo ago';
    return Math.floor(days / 365) + ' yr ago';
  }

  /** True when a timestamp is older than `staleDays` (default 30). */
  function isStale(at, now, staleDays) {
    if (!at || !isFinite(at)) return false;
    const current = now == null ? Date.now() : now;
    const limit = (staleDays == null ? STALE_DAYS : staleDays) * DAY;
    return current - at >= limit;
  }

  /** Local Monday 00:00 (or another weekday if weekStartsOn is given). */
  function startOfWeek(ts, weekStartsOn) {
    const start = weekStartsOn == null ? 1 : weekStartsOn;
    const d = new Date(ts == null ? Date.now() : ts);
    d.setHours(0, 0, 0, 0);
    const diff = (d.getDay() - start + 7) % 7;
    d.setDate(d.getDate() - diff);
    return d.getTime();
  }

  function isPieceUnit(unit) {
    const u = String(unit == null ? '' : unit).trim().toLowerCase();
    return u === 'pc' || u === 'pcs' || u === 'piece' || u === 'pieces';
  }

  /** Grams in one of the supported weight units, or null for other units. */
  function weightGramsPerUnit(unit) {
    const u = String(unit == null ? '' : unit).trim().toLowerCase();
    if (u === '100g' || u === '100 g' || u === 'per 100g' || u === 'per 100 g') return 100;
    if (u === 'g' || u === 'gram' || u === 'grams') return 1;
    if (u === 'kg' || u === 'kilo' || u === 'kilos' || u === 'kilogram' || u === 'kilograms') {
      return 1000;
    }
    return null;
  }

  function isWeightUnit(unit) {
    return weightGramsPerUnit(unit) != null;
  }

  /**
   * Canonical pricing basis for separating weight (`kg`/`g`) and per-piece (`pc`)
   * price history: returns `'weight'`, `'pc'`, or `null` (for pack/can/etc.).
   */
  function unitBasisFor(unit, priceUnit) {
    if (priceUnit === 'pc' || isPieceUnit(priceUnit)) return 'pc';
    if (isWeightUnit(priceUnit)) return 'weight';
    if (isPieceUnit(unit)) return 'pc';
    if (isWeightUnit(unit)) return 'weight';
    if (!unit) return 'pc';
    return null;
  }

  const NON_PIECE_LEADING_UNITS =
    /^(kg|kilo|kilos|kilogram|kilograms|g|gram|grams|ml|l|liter|liters|pack|packs|can|cans|jar|jars|bottle|bottles|loaf|loaves|box|boxes|bar|bars|roll|rolls|tub|tubs|sachet|sachets|bundle|bundles|tray|trays|dozen)$/i;

  /**
   * Parse optional unit hints and leading counts from quick-add input, e.g.:
   * - "banana pc" / "banana (pc)" / "banana each" -> qty 1, priceUnit 'pc', pieceHint true
   * - "3 bananas" / "4x banana" -> qty 3/4, pieceHint true
   * - "5 pcs tomatoes" -> qty 5, explicitPiece true, pieceHint true
   * - "mango g" / "500g mango" / "2 kg rice" -> weight qty (canonical kg) + priceUnit 'g'|'kg'
   * Leaves hyphenated names ("3-in-1 coffee") intact.
   */
  function parseQuickAdd(raw) {
    let text = String(raw == null ? '' : raw).trim().replace(/\s+/g, ' ');
    if (!text) {
      return {
        name: '',
        qty: 1,
        priceUnit: null,
        pieceHint: false,
        explicitPiece: false,
        weightHint: null,
      };
    }

    let qty = 1;
    let pieceHint = false;
    let explicitPiece = false;
    let weightHint = null;

    const trailingWeight = text.match(
      /^(.*?)\s*(?:\((kg|kilos?|kilograms?|g|grams?)\)|(?:\/|\s)\s*(kg|kilos?|kilograms?|g|grams?))$/i
    );
    if (trailingWeight && trailingWeight[1] && trailingWeight[1].trim()) {
      const unitToken = trailingWeight[2] || trailingWeight[3];
      text = trailingWeight[1].trim();
      weightHint = weightGramsPerUnit(unitToken) === 1 ? 'g' : 'kg';
    } else {
      const trailingPiece = text.match(
        /^(.*?)\s*(?:\((pcs?|pieces?|each)\)|(?:\/|\s)\s*(pcs?|pieces?|each))$/i
      );
      if (trailingPiece && trailingPiece[1] && trailingPiece[1].trim()) {
        text = trailingPiece[1].trim();
        pieceHint = true;
        explicitPiece = true;
      }
    }

    const leadingWeight = text.match(
      /^(\d+(?:\.\d+)?)\s*(kg|kilos?|kilograms?|g|grams?)\s+(.+)$/i
    );
    if (leadingWeight && leadingWeight[3] && leadingWeight[3].trim()) {
      const amount = Number(leadingWeight[1]);
      const unitToken = leadingWeight[2];
      const wUnit = weightGramsPerUnit(unitToken) === 1 ? 'g' : 'kg';
      const rest = leadingWeight[3].trim();
      if (isFinite(amount) && amount > 0 && !/^in\b/i.test(rest.split(/\s+/)[0])) {
        const canonical = convertQtyUnit(amount, wUnit, 'kg');
        if (canonical > 0) {
          qty = Math.min(1000, canonical);
          text = rest;
          weightHint = wUnit;
          pieceHint = false;
          explicitPiece = false;
        }
      }
    } else {
      const leading = text.match(/^(\d+)\s*(?:[x×]\s*|\s+)(?:(pcs?|pieces?|each)\s+)?(.+)$/i);
      if (leading) {
        const n = Math.round(Number(leading[1]));
        const hasPieceWord = !!leading[2];
        const rest = leading[3].trim();
        const firstWord = rest.split(/\s+/)[0];
        if (
          n > 0 &&
          rest &&
          !/^in\b/i.test(firstWord) &&
          (hasPieceWord || !NON_PIECE_LEADING_UNITS.test(firstWord))
        ) {
          qty = Math.min(999, n);
          text = rest;
          if (!weightHint) {
            pieceHint = true;
            if (hasPieceWord) explicitPiece = true;
          }
        }
      }
    }

    const priceUnit = weightHint || (explicitPiece ? 'pc' : null);
    return {
      name: text,
      qty: qty,
      priceUnit: priceUnit,
      pieceHint: pieceHint,
      explicitPiece: explicitPiece,
      weightHint: weightHint,
    };
  }

  function catalogKeys(item) {
    if (!item) return [];
    return [item.name]
      .concat(item.aliases || [])
      .map(function (name) { return keyOf(plainName(name)); })
      .filter(Boolean);
  }

  function daMatch(name, daItems) {
    const key = keyOf(plainName(name));
    if (!key || !Array.isArray(daItems)) return null;
    for (const item of daItems) {
      if (catalogKeys(item).includes(key)) return item;
    }
    return null;
  }

  function historyPointBasis(point, catalogMatch) {
    if (point && (point.unitBasis === 'weight' || point.unitBasis === 'pc')) {
      return point.unitBasis;
    }
    if (point && point.unit) {
      const fromPoint = unitBasisFor(point.unit, point.priceUnit);
      if (fromPoint) return fromPoint;
    }
    if (catalogMatch && catalogMatch.unit) {
      return unitBasisFor(catalogMatch.unit);
    }
    return null;
  }

  function pointMatchesBasis(point, targetBasis, catalogMatch) {
    if (!targetBasis) return true;
    const pointBasis = historyPointBasis(point, catalogMatch);
    if (targetBasis === 'base') return pointBasis == null;
    if (pointBasis) return pointBasis === targetBasis;
    // Legacy untagged points without a catalog match belonged to default per-piece/unit entry.
    return targetBasis !== 'weight';
  }

  /**
   * Max-estimate selection, freshest source first:
   * 1. most recent price for this item at this store
   * 2. highest of the last 3 prices for this item (any store)
   * 3. top of the bundled catalog range (DA raw goods or common staples)
   * 4. blank
   *
   * When `unitBasis` (or `unit`/`priceUnit`) is `'weight'` or `'pc'`, history
   * and catalog fallbacks stay isolated by basis so piece and per-kg prices
   * never overwrite each other.
   *
   * Catalog items may carry `source: 'da' | 'common'`; items without one are
   * treated as DA for backwards compatibility.
   */
  function estimateFor(options) {
    const opts = options || {};
    const name = opts.name;
    const storeId = opts.storeId;
    const history = opts.history || [];
    const catalog = opts.catalogItems || opts.daItems || [];
    const key = keyOf(plainName(name));
    if (!key) return { price: null, source: null };

    const da = daMatch(name, catalog);
    const explicitBasis =
      opts.unitBasis === 'weight' ||
      opts.unitBasis === 'pc' ||
      opts.unitBasis === 'base'
        ? opts.unitBasis
        : null;
    const contextBasis =
      opts.unit != null || opts.priceUnit != null
        ? unitBasisFor(opts.unit, opts.priceUnit)
        : null;
    const targetBasis =
      explicitBasis ||
      contextBasis ||
      (opts.unit && !isWeightUnit(opts.unit) && !isPieceUnit(opts.unit)
        ? 'base'
        : null);

    const points = history
      .filter(function (p) {
        return (
          keyOf(plainName(p.key || p.name)) === key &&
          p.price != null &&
          pointMatchesBasis(p, targetBasis, da)
        );
      })
      .sort(function (a, b) {
        return b.at - a.at;
      });

    const atStore = points.find(function (p) {
      return p.storeId === storeId;
    });
    if (atStore) {
      return {
        price: atStore.price,
        source: {
          type: 'store',
          at: atStore.at,
          storeId: atStore.storeId,
          unitBasis: historyPointBasis(atStore, da),
        },
      };
    }

    if (points.length) {
      const recent = points.slice(0, 3);
      let top = recent[0];
      for (const p of recent) {
        if (p.price > top.price) top = p;
      }
      return {
        price: top.price,
        source: {
          type: 'high',
          at: recent[0].at,
          count: recent.length,
          storeId: top.storeId,
          unitBasis: historyPointBasis(top, da),
        },
      };
    }

    if (da) {
      const daBasis = unitBasisFor(da.unit);
      // Keep bases apart: weight/pc must not inherit a pack/can catalog price,
      // base/pack must not inherit a piece/weight price, and vice versa.
      const daMatches =
        !targetBasis ||
        (targetBasis === 'base' ? daBasis == null : daBasis === targetBasis);
      if (daMatches) {
        const price = da.high != null ? da.high : da.price;
        if (price != null) {
          return {
            price: price,
            source: {
              type: da.source || 'da',
              at: null,
              item: da.name,
              unit: da.unit || '',
            },
          };
        }
      }
    }

    return { price: null, source: null };
  }

  /** Unit price for an entry (what one piece/pack/kg costs). */
  function entryPrice(entry) {
    if (!entry) return null;
    return entry.checked ? (entry.actual != null ? entry.actual : entry.est) : entry.est;
  }

  /** Line total for an entry: unit price × quantity. */
  function entryLinePrice(entry) {
    const unit = entryPrice(entry);
    if (unit == null) return null;
    const qty = entry && Number(entry.qty) > 0 ? Number(entry.qty) : 1;
    return round2(unit * qty);
  }

  function totals(entries) {
    let actual = 0;
    let est = 0;
    let unpriced = 0;
    let checkedCount = 0;
    const list = entries || [];
    for (const entry of list) {
      const price = entryLinePrice(entry);
      if (entry.checked) {
        checkedCount += 1;
        if (price == null) unpriced += 1;
        else actual += price;
      } else {
        if (price == null) unpriced += 1;
        else est += price;
      }
    }
    return {
      actual: round2(actual),
      est: round2(est),
      projected: round2(actual + est),
      unpriced: unpriced,
      checkedCount: checkedCount,
      total: list.length,
    };
  }

  function weekTotals(options) {
    const opts = options || {};
    const trips = opts.trips || [];
    const entries = opts.entries || [];
    const weekStart = opts.weekStart == null ? startOfWeek(Date.now()) : opts.weekStart;
    const budget = Number(opts.budget) || 0;

    let priorActual = 0;
    for (const trip of trips) {
      if ((trip.endedAt || 0) >= weekStart) {
        priorActual += Number(trip.actualTotal) || 0;
      }
    }
    priorActual = round2(priorActual);

    const t = totals(entries);
    const spent = round2(priorActual + t.actual);
    const projected = round2(spent + t.est);
    const left = budget > 0 ? round2(budget - projected) : null;

    return {
      priorActual: priorActual,
      tripActual: t.actual,
      tripEst: t.est,
      spent: spent,
      projected: projected,
      budget: budget,
      left: left,
      ratio: budget > 0 ? projected / budget : 0,
      unpriced: t.unpriced,
      checkedCount: t.checkedCount,
      total: t.total,
    };
  }

  /** Total spent on snack-category items this week (trips + checked list items). */
  function snackWeekTotal(options) {
    const opts = options || {};
    const trips = opts.trips || [];
    const entries = opts.entries || [];
    const weekStart = opts.weekStart == null ? startOfWeek(Date.now()) : opts.weekStart;
    let total = 0;
    for (const trip of trips) {
      if (!trip || (trip.endedAt || 0) < weekStart) continue;
      const items = Array.isArray(trip.items) ? trip.items : [];
      for (const item of items) {
        if (!item || itemCategory(plainName(item.name)) !== 'snacks') continue;
        const qty = Number(item.qty) > 0 ? Number(item.qty) : 1;
        let line = item.lineTotal != null ? Number(item.lineTotal) : null;
        if (line == null || !isFinite(line)) {
          const price = item.price != null ? Number(item.price) : null;
          line = price != null && isFinite(price) ? price * qty : null;
        }
        if (line != null && isFinite(line)) total += line;
      }
    }
    for (const entry of entries) {
      if (!entry || !entry.checked) continue;
      if (itemCategory(plainName(entry.name)) !== 'snacks') continue;
      const line = entryLinePrice(entry);
      if (line != null && isFinite(line)) total += line;
    }
    return round2(total);
  }

  function addHistory(history, point, max) {
    const cap = max == null ? 600 : max;
    const next = (history || []).concat([point]);
    next.sort(function (a, b) {
      return b.at - a.at;
    });
    return next.slice(0, cap);
  }

  /** Build a candidate map keyed by plural-insensitive item key from history. */
  function aggregateHistoryCandidates(history, storeId) {
    const byKey = new Map();
    for (const point of history || []) {
      if (!point) continue;
      const name = plainName(point.name || point.key);
      const key = keyOf(name);
      if (!key) continue;
      let cand = byKey.get(key);
      if (!cand) {
        cand = {
          matchKey: key,
          key: point.key || keyOf(name),
          name: name,
          count: 0,
          latestAt: 0,
          hasStore: false,
          da: null,
        };
        byKey.set(key, cand);
      }
      cand.count += 1;
      if ((point.at || 0) >= cand.latestAt) {
        cand.latestAt = point.at || 0;
        cand.name = name;
      }
      if (point.storeId === storeId) cand.hasStore = true;
    }
    return byKey;
  }

  function hydrateSuggestions(rows, storeId, history, catalog, unitBasis) {
    return rows.map(function (row) {
      const cand = row.cand;
      // With no typed hint, preview the catalog item's natural basis so a
      // per-piece history point does not masquerade as the pack/kg price.
      const catalogItem = cand.da || daMatch(cand.name, catalog);
      const catalogBasis =
        catalogItem && catalogItem.unit
          ? unitBasisFor(catalogItem.unit) ||
            (!isWeightUnit(catalogItem.unit) && !isPieceUnit(catalogItem.unit)
              ? 'base'
              : null)
          : null;
      const est = estimateFor({
        name: cand.name,
        storeId: storeId,
        history: history,
        catalogItems: catalog,
        unitBasis: unitBasis || catalogBasis,
      });
      return {
        key: cand.key,
        matchKey: cand.matchKey,
        name: cand.name,
        count: cand.count,
        latestAt: cand.latestAt,
        hasStore: cand.hasStore,
        da: cand.da,
        packSize: catalogItem && catalogItem.packSize ? String(catalogItem.packSize) : null,
        price: est.price,
        source: est.source,
      };
    });
  }

  /**
   * Autocomplete candidates from history + bundled catalog (DA + common staples),
   * ranked with same-store history first, then match quality, frequency and recency.
   * Excludes keys already on the list.
   */
  function suggest(options) {
    const opts = options || {};
    const query = keyOf(plainName(opts.query));
    if (!query) return [];
    const history = opts.history || [];
    const catalog = opts.catalogItems || opts.daItems || [];
    const storeId = opts.storeId;
    const excluded = new Set(
      (opts.excludeKeys || []).map(function (k) { return keyOf(plainName(k)); })
    );
    const limit = opts.limit == null ? 6 : opts.limit;
    const now = opts.now == null ? Date.now() : opts.now;

    const byKey = aggregateHistoryCandidates(history, storeId);

    for (const item of catalog) {
      const keys = catalogKeys(item);
      if (!keys.length) continue;
      let matched = false;
      for (const key of keys) {
        const existing = byKey.get(key);
        if (existing) {
          if (!existing.da) existing.da = item;
          matched = true;
        }
      }
      if (matched) continue;
      const clean = plainName(item.name);
      const key = keyOf(clean);
      if (!key || byKey.has(key)) continue;
      byKey.set(key, {
        matchKey: key,
        key: key,
        name: clean,
        count: 0,
        latestAt: 0,
        hasStore: false,
        da: item,
      });
    }

    const scored = [];
    for (const cand of byKey.values()) {
      if (excluded.has(cand.matchKey)) continue;

      let score = 0;
      const names = [cand.name].concat(
        cand.da ? [cand.da.name].concat(cand.da.aliases || []) : []
      );
      for (const name of names) {
        const key = keyOf(plainName(name));
        if (!key) continue;
        let s = 0;
        if (key === query) s = 100;
        else if (key.startsWith(query)) s = 80;
        else if (
          key.split(' ').some(function (word) {
            return word.startsWith(query);
          })
        )
          s = 55;
        else if (key.includes(query)) s = 30;
        if (s > score) score = s;
      }
      if (!score) continue;

      // Her own history always outranks a DA-only match, even when the DA
      // name happens to match the query more literally.
      if (cand.count > 0) score += 20;
      if (cand.hasStore) score += 25;
      score += Math.min(cand.count, 10) * 2;
      if (cand.latestAt && now - cand.latestAt < 30 * DAY) score += 5;

      scored.push({ cand: cand, score: score });
    }

    scored.sort(function (a, b) {
      const storeRank = Number(b.cand.hasStore) - Number(a.cand.hasStore);
      return storeRank || b.score - a.score || a.cand.name.localeCompare(b.cand.name);
    });

    return hydrateSuggestions(
      scored.slice(0, limit),
      storeId,
      history,
      catalog,
      opts.unitBasis
    );
  }

  /**
   * Top frequent/recent items from her own history for zero-query quick-add,
   * prioritizing same-store items and excluding keys already on the list.
   */
  function frequentSuggestions(options) {
    const opts = options || {};
    const history = opts.history || [];
    if (!history.length) return [];
    const catalog = opts.catalogItems || opts.daItems || [];
    const storeId = opts.storeId;
    const excluded = new Set(
      (opts.excludeKeys || []).map(function (k) { return keyOf(plainName(k)); })
    );
    const limit = opts.limit == null ? 5 : opts.limit;
    const now = opts.now == null ? Date.now() : opts.now;

    const byKey = aggregateHistoryCandidates(history, storeId);
    const catalogByKey = new Map();
    for (const item of catalog) {
      for (const k of catalogKeys(item)) {
        if (!catalogByKey.has(k)) catalogByKey.set(k, item);
      }
    }

    const scored = [];
    for (const cand of byKey.values()) {
      if (excluded.has(cand.matchKey)) continue;
      cand.da = catalogByKey.get(cand.matchKey) || null;
      let score = Math.min(cand.count, 12) * 3;
      if (cand.hasStore) score += 10;
      if (cand.latestAt && now - cand.latestAt < 30 * DAY) score += 4;
      scored.push({ cand: cand, score: score });
    }

    scored.sort(function (a, b) {
      const storeRank = Number(b.cand.hasStore) - Number(a.cand.hasStore);
      return (
        storeRank ||
        b.score - a.score ||
        b.cand.latestAt - a.cand.latestAt ||
        a.cand.name.localeCompare(b.cand.name)
      );
    });

    return hydrateSuggestions(
      scored.slice(0, limit),
      storeId,
      history,
      catalog,
      opts.unitBasis
    );
  }

  /** Optional meal-cost math: pack price / (pieces per pack / pieces per meal). */
  function costPerMeal(options) {
    const opts = options || {};
    const price = Number(opts.packPrice);
    const perPack = Number(opts.piecesPerPack);
    const perMeal = Number(opts.piecesPerMeal);
    if (!isFinite(price) || price < 0) return null;
    if (!isFinite(perPack) || perPack <= 0) return null;
    if (!isFinite(perMeal) || perMeal <= 0) return null;
    const meals = perPack / perMeal;
    if (!(meals > 0)) return null;
    return { meals: meals, cost: price / meals };
  }

  /**
   * Unit-aware meal cost. The item price is always per unit:
   * - pricedPer 'piece' (or a per-piece unit): pack price = unitPrice × piecesPerPack
   *   (e.g. 12 eggs at ₱12 each, 12 per pack -> ₱144 pack, 12 meals at 1 each).
   * - pricedPer 'pack' (or a pack-like unit): the unit price already is the pack price
   *   (e.g. a ₱190 hotdog pack with 22 pieces, 2 per meal -> 11 meals).
   * The explicit `pricedPer` lets any item, including vegetables sold by kg or piece,
   * choose the right basis. Unknown units fall back to pack pricing.
   */
  function mealCostForEntry(options) {
    const opts = options || {};
    const unitPrice = Number(opts.unitPrice);
    const perPack = Number(opts.piecesPerPack);
    const perMeal = Number(opts.piecesPerMeal);
    if (!isFinite(unitPrice) || unitPrice < 0) return null;
    if (!isFinite(perPack) || perPack <= 0) return null;
    if (!isFinite(perMeal) || perMeal <= 0) return null;

    const unit = String(opts.unit || '').toLowerCase();
    const unitIsPiece =
      unit === 'pc' || unit === 'pcs' || unit === 'piece' || unit === 'pieces';
    const pricedPer =
      opts.pricedPer === 'piece' || opts.pricedPer === 'pack'
        ? opts.pricedPer
        : unitIsPiece
          ? 'piece'
          : 'pack';
    const pricedPerPiece = pricedPer === 'piece';
    const packPrice = pricedPerPiece ? unitPrice * perPack : unitPrice;
    const meals = perPack / perMeal;
    if (!(meals > 0)) return null;
    return {
      packPrice: round2(packPrice),
      meals: meals,
      cost: packPrice / meals,
      pricedPer: pricedPer,
      pricedPerPiece: pricedPerPiece,
    };
  }

  /**
   * Convert a price between weight units, e.g. ₱110 per kg -> ₱0.11 per gram.
   * Values round to 4 decimals so kg <-> g round-trips cleanly.
   */
  function convertPriceUnit(price, fromUnit, toUnit) {
    if (price == null) return null;
    const n = Number(price);
    if (!isFinite(n)) return null;
    const from = weightGramsPerUnit(fromUnit);
    const to = weightGramsPerUnit(toUnit);
    if (!from || !to || from === to) return n;
    return Math.round((n * to) / from * 10000) / 10000;
  }

  /**
   * Convert a quantity between weight units, e.g. 1 kg -> 1000 g.
   * Values round to 3 decimals so fractional kilos stay readable.
   */
  function convertQtyUnit(qty, fromUnit, toUnit) {
    if (qty == null) return null;
    const n = Number(qty);
    if (!isFinite(n)) return null;
    const from = weightGramsPerUnit(fromUnit);
    const to = weightGramsPerUnit(toUnit);
    if (!from || !to || from === to) return n;
    return Math.round((n * from) / to * 1000) / 1000;
  }

  /** Most recent finished trip by endedAt, or null. */
  function latestTrip(trips) {
    let latest = null;
    for (const trip of trips || []) {
      if (!trip || !(Number(trip.endedAt) > 0)) continue;
      if (!latest || Number(trip.endedAt) > Number(latest.endedAt)) latest = trip;
    }
    return latest;
  }

  /**
   * Items to copy from the most recent finished trip for "Buy again".
   * Skips items already on the list (case/space/plural-insensitive) and keeps
   * the last paid unit price from that trip.
   */
  function buyAgainPlan(options) {
    const opts = options || {};
    const trip = latestTrip(opts.trips || []);
    if (!trip) return { trip: null, items: [] };
    const existing = new Set();
    for (const entry of opts.entries || []) {
      if (!entry) continue;
      const key = keyOf(plainName(entry.name || entry.key));
      if (key) existing.add(key);
    }
    const seen = new Set();
    const items = [];
    for (const raw of trip.items || []) {
      if (!raw) continue;
      const name = plainName(raw.name);
      const key = keyOf(name);
      if (!key || existing.has(key) || seen.has(key)) continue;
      seen.add(key);
      const qtyRaw = Number(raw.qty);
      const price = raw.price != null && isFinite(Number(raw.price)) ? Number(raw.price) : null;
      items.push({
        name: name,
        key: key,
        qty: isFinite(qtyRaw) && qtyRaw > 0 ? qtyRaw : 1,
        unit: raw.unit ? String(raw.unit) : null,
        priceUnit: raw.priceUnit || null,
        price: price,
      });
    }
    return { trip: trip, items: items };
  }

  /**
   * One-time-safe data migration: canonicalize keys, strip unit suffixes from
   * item names, and merge duplicate entries/packs/units. Every history point is
   * kept (just re-keyed), so no price history is lost.
   */
  function migrateItemData(data) {
    const src = data || {};
    let changed = false;

    const history = (Array.isArray(src.history) ? src.history : []).map(function (point) {
      if (!point || typeof point !== 'object') return point;
      const name = plainName(point.name);
      const key = keyOf(name || point.key);
      if (name !== point.name || key !== point.key) changed = true;
      return Object.assign({}, point, { name: name, key: key });
    });

    const entriesIn = Array.isArray(src.entries) ? src.entries : [];
    const order = [];
    const groups = new Map();
    entriesIn.forEach(function (rawEntry) {
      if (!rawEntry || typeof rawEntry !== 'object') return;
      const name = plainName(rawEntry.name);
      const key = keyOf(name);
      const basis = unitBasisFor(rawEntry.unit, rawEntry.priceUnit) || '';
      const groupKey = key + '|' + basis;
      const entry = Object.assign({}, rawEntry, { name: name, key: key });
      if (name !== rawEntry.name || key !== rawEntry.key) changed = true;
      const existing = groups.get(groupKey);
      if (!existing) {
        groups.set(groupKey, entry);
        order.push(groupKey);
        return;
      }
      changed = true;
      const qtyA = Number(existing.qty) > 0 ? Number(existing.qty) : 1;
      const qtyB = Number(entry.qty) > 0 ? Number(entry.qty) : 1;
      existing.qty = qtyA + qtyB;
      if (entry.checked && !existing.checked) {
        existing.checked = true;
        if (entry.actual != null) existing.actual = entry.actual;
      } else if (entry.checked && existing.checked && existing.actual == null && entry.actual != null) {
        existing.actual = entry.actual;
      }
      if (!existing.pack && entry.pack) existing.pack = entry.pack;
      if (existing.est == null && entry.est != null) {
        existing.est = entry.est;
        existing.estSource = entry.estSource;
      }
    });
    const entries = order.map(function (groupKey) { return groups.get(groupKey); });

    const packsIn =
      src.packs && typeof src.packs === 'object' && !Array.isArray(src.packs) ? src.packs : {};
    const packs = {};
    Object.keys(packsIn).forEach(function (rawKey) {
      const key = keyOf(rawKey);
      if (!key) return;
      if (key !== rawKey) changed = true;
      if (Object.prototype.hasOwnProperty.call(packs, key)) {
        changed = true;
        return;
      }
      packs[key] = packsIn[rawKey];
    });

    const unitsIn =
      src.units && typeof src.units === 'object' && !Array.isArray(src.units) ? src.units : {};
    const units = {};
    Object.keys(unitsIn).forEach(function (storeId) {
      const byKey = unitsIn[storeId];
      if (!byKey || typeof byKey !== 'object' || Array.isArray(byKey)) return;
      const clean = {};
      Object.keys(byKey).forEach(function (rawKey) {
        const key = keyOf(rawKey);
        if (!key) return;
        if (key !== rawKey) changed = true;
        if (Object.prototype.hasOwnProperty.call(clean, key)) {
          changed = true;
          return;
        }
        clean[key] = byKey[rawKey];
      });
      units[storeId] = clean;
    });

    return {
      history: history,
      entries: entries,
      packs: packs,
      units: units,
      changed: changed,
    };
  }

  /**
   * Apply a row-level price edit. Defaults to the safer "today" mode so one tap
   * or one typed value never overwrites the saved normal price. Returns the
   * updated entry copy and an optional history point for "normal" mode.
   */
  function rowPriceEdit(entry, price, options) {
    const opts = options || {};
    const now = opts.now == null ? Date.now() : opts.now;
    const mode = opts.mode === 'normal' ? 'normal' : 'today';
    const storeId = opts.storeId || null;
    const next = Object.assign({}, entry);
    if (entry && entry.checked) {
      next.actual = price;
    } else if (entry) {
      next.est = price;
      if (price == null) next.estSource = null;
      else if (mode === 'normal') {
        next.estSource = { type: 'store', at: now, storeId: storeId };
      } else {
        next.estSource = { type: 'today', at: now };
      }
    }
    const historyPoint =
      price != null && mode === 'normal' && entry && !entry.checked
        ? {
            name: plainName(entry.name),
            key: keyOf(plainName(entry.name)),
            storeId: storeId,
            price: price,
            unitBasis: unitBasisFor(entry.unit, entry.priceUnit),
            source: 'manual',
            at: now,
          }
        : null;
    return { entry: next, historyPoint: historyPoint, mode: mode };
  }

  /** Step a price by delta, never below zero, rounded to decimals places. */
  function stepPrice(current, delta, decimals) {
    const places = decimals == null ? 2 : Math.max(0, Math.min(6, decimals));
    const base = current == null || !isFinite(Number(current)) ? 0 : Number(current);
    const factor = Math.pow(10, places);
    const next = Math.round((base + Number(delta)) * factor) / factor;
    return next < 0 ? 0 : next;
  }

  function buildBackup(state, exportedAt) {
    return {
      app: 'grocery-list',
      version: 1,
      exportedAt: exportedAt || new Date().toISOString(),
      data: state,
    };
  }

  function parseBackup(text) {
    let parsed;
    try {
      parsed = JSON.parse(String(text));
    } catch (err) {
      throw new Error('Not a grocery backup');
    }
    const data = parsed && parsed.data ? parsed.data : parsed;
    if (
      !data ||
      typeof data !== 'object' ||
      (!data.list && !data.history && !data.trips && !data.stores)
    ) {
      throw new Error('Not a grocery backup');
    }
    return {
      app: 'grocery-list',
      version: parsed && parsed.version ? parsed.version : 1,
      exportedAt: parsed && parsed.exportedAt ? parsed.exportedAt : null,
      data: data,
    };
  }

  function round2(n) {
    return Math.round(Number(n) * 100) / 100;
  }

  return {
    DAY: DAY,
    STALE_DAYS: STALE_DAYS,
    norm: norm,
    keyOf: keyOf,
    plainName: plainName,
    catalogSourceLabel: catalogSourceLabel,
    formatDate: formatDate,
    suggestionMetaText: suggestionMetaText,
    itemCategory: itemCategory,
    fallbackLetter: fallbackLetter,
    fallbackColorIndex: fallbackColorIndex,
    parsePrice: parsePrice,
    formatPeso: formatPeso,
    relativeAge: relativeAge,
    isStale: isStale,
    startOfWeek: startOfWeek,
    daMatch: daMatch,
    estimateFor: estimateFor,
    entryPrice: entryPrice,
    entryLinePrice: entryLinePrice,
    totals: totals,
    weekTotals: weekTotals,
    snackWeekTotal: snackWeekTotal,
    addHistory: addHistory,
    suggest: suggest,
    frequentSuggestions: frequentSuggestions,
    latestTrip: latestTrip,
    buyAgainPlan: buyAgainPlan,
    migrateItemData: migrateItemData,
    rowPriceEdit: rowPriceEdit,
    stepPrice: stepPrice,
    buildBackup: buildBackup,
    parseBackup: parseBackup,
    costPerMeal: costPerMeal,
    mealCostForEntry: mealCostForEntry,
    isPieceUnit: isPieceUnit,
    weightGramsPerUnit: weightGramsPerUnit,
    isWeightUnit: isWeightUnit,
    unitBasisFor: unitBasisFor,
    parseQuickAdd: parseQuickAdd,
    convertPriceUnit: convertPriceUnit,
    convertQtyUnit: convertQtyUnit,
    round2: round2,
  };
});
