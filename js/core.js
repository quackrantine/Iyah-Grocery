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

  /** Lowercase, strip accents/punctuation so "Pork  Kasim" === "pork kasim". */
  function norm(value) {
    return String(value == null ? '' : value)
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function keyOf(name) {
    return norm(name);
  }

  /** "₱45" / "45.50" / "1,200" / "" -> number or null. */
  function parsePrice(raw) {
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
    return Math.round(n * 100) / 100;
  }

  /** Display money: ₱1,234 or ₱16.90. */
  function formatPeso(n) {
    if (n == null || !isFinite(n)) return '—';
    const rounded = Math.round(Number(n) * 100) / 100;
    const hasCents = Math.abs(rounded % 1) > 0.0001;
    const sign = rounded < 0 ? '-' : '';
    return (
      sign +
      '₱' +
      Math.abs(rounded).toLocaleString('en-PH', {
        minimumFractionDigits: hasCents ? 2 : 0,
        maximumFractionDigits: 2,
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

  function daMatch(name, daItems) {
    const key = keyOf(name);
    if (!key || !Array.isArray(daItems)) return null;
    for (const item of daItems) {
      const keys = [item.name].concat(item.aliases || []).map(keyOf);
      if (keys.includes(key)) return item;
    }
    return null;
  }

  /**
   * Max-estimate selection, freshest source first:
   * 1. most recent price for this item at this store
   * 2. highest of the last 3 prices for this item (any store)
   * 3. top of the bundled catalog range (DA raw goods or common staples)
   * 4. blank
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
    const key = keyOf(name);
    if (!key) return { price: null, source: null };

    const points = history
      .filter(function (p) {
        return (p.key || keyOf(p.name)) === key && p.price != null;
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
        source: { type: 'store', at: atStore.at, storeId: atStore.storeId },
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
        },
      };
    }

    const da = daMatch(name, catalog);
    if (da) {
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

  function addHistory(history, point, max) {
    const cap = max == null ? 600 : max;
    const next = (history || []).concat([point]);
    next.sort(function (a, b) {
      return b.at - a.at;
    });
    return next.slice(0, cap);
  }

  /** Build a candidate map keyed by normalized item name from history. */
  function aggregateHistoryCandidates(history, storeId) {
    const byKey = new Map();
    for (const point of history || []) {
      const key = point.key || keyOf(point.name);
      if (!key) continue;
      let cand = byKey.get(key);
      if (!cand) {
        cand = {
          key: key,
          name: point.name,
          count: 0,
          latestAt: 0,
          hasStore: false,
          da: null,
        };
        byKey.set(key, cand);
      }
      cand.count += 1;
      if (point.at > cand.latestAt) {
        cand.latestAt = point.at;
        cand.name = point.name;
      }
      if (point.storeId === storeId) cand.hasStore = true;
    }
    return byKey;
  }

  function hydrateSuggestions(rows, storeId, history, catalog) {
    return rows.map(function (row) {
      const cand = row.cand;
      const est = estimateFor({
        name: cand.name,
        storeId: storeId,
        history: history,
        catalogItems: catalog,
      });
      return {
        key: cand.key,
        name: cand.name,
        count: cand.count,
        latestAt: cand.latestAt,
        hasStore: cand.hasStore,
        da: cand.da,
        price: est.price,
        source: est.source,
      };
    });
  }

  /**
   * Autocomplete candidates from history + bundled catalog (DA + common staples),
   * ranked by match quality, same-store use, frequency and recency.
   * Excludes keys already on the list.
   */
  function suggest(options) {
    const opts = options || {};
    const query = keyOf(opts.query);
    if (!query) return [];
    const history = opts.history || [];
    const catalog = opts.catalogItems || opts.daItems || [];
    const storeId = opts.storeId;
    const excludeKeys = opts.excludeKeys || [];
    const limit = opts.limit == null ? 6 : opts.limit;
    const now = opts.now == null ? Date.now() : opts.now;

    const byKey = aggregateHistoryCandidates(history, storeId);

    for (const item of catalog) {
      const key = keyOf(item.name);
      if (!key) continue;
      let cand = byKey.get(key);
      if (!cand) {
        cand = {
          key: key,
          name: item.name,
          count: 0,
          latestAt: 0,
          hasStore: false,
          da: null,
        };
        byKey.set(key, cand);
      }
      cand.da = item;
    }

    const scored = [];
    for (const cand of byKey.values()) {
      if (excludeKeys.includes(cand.key)) continue;

      let score = 0;
      const names = [cand.name].concat(cand.da ? cand.da.aliases || [] : []);
      for (const name of names) {
        const key = keyOf(name);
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
      return b.score - a.score || a.cand.name.localeCompare(b.cand.name);
    });

    return hydrateSuggestions(scored.slice(0, limit), storeId, history, catalog);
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
    const excludeKeys = opts.excludeKeys || [];
    const limit = opts.limit == null ? 5 : opts.limit;
    const now = opts.now == null ? Date.now() : opts.now;

    const byKey = aggregateHistoryCandidates(history, storeId);
    const catalogByKey = new Map();
    for (const item of catalog) {
      const k = keyOf(item.name);
      if (k) catalogByKey.set(k, item);
    }

    const scored = [];
    for (const cand of byKey.values()) {
      if (excludeKeys.includes(cand.key)) continue;
      cand.da = catalogByKey.get(cand.key) || null;
      let score = Math.min(cand.count, 12) * 3;
      if (cand.hasStore) score += 10;
      if (cand.latestAt && now - cand.latestAt < 30 * DAY) score += 4;
      scored.push({ cand: cand, score: score });
    }

    scored.sort(function (a, b) {
      return (
        b.score - a.score ||
        b.cand.latestAt - a.cand.latestAt ||
        a.cand.name.localeCompare(b.cand.name)
      );
    });

    return hydrateSuggestions(scored.slice(0, limit), storeId, history, catalog);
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

  function round2(n) {
    return Math.round(Number(n) * 100) / 100;
  }

  return {
    DAY: DAY,
    STALE_DAYS: STALE_DAYS,
    norm: norm,
    keyOf: keyOf,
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
    addHistory: addHistory,
    suggest: suggest,
    frequentSuggestions: frequentSuggestions,
    costPerMeal: costPerMeal,
    mealCostForEntry: mealCostForEntry,
    round2: round2,
  };
});
