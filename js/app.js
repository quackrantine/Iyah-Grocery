/*
 * Grocery Budget App — Phase 1 UI
 * Vanilla JS, no framework, no network. All data lives in localStorage.
 */
(function () {
  'use strict';

  const core = window.GroceryCore;
  const DA = window.DA_PRICES || { items: [], note: '', label: 'Rough estimate' };
  const COMMON = window.COMMON_ITEMS || { items: [], note: '', label: 'Rough estimate' };
  const DB_KEY = 'grocery.v1';
  const MAX_HISTORY = 600;
  const MAX_TRIPS = 52;

  const CATALOG = []
    .concat(
      (DA.items || []).map(function (item) {
        return Object.assign({}, item, { source: item.source || 'da' });
      })
    )
    .concat(
      (COMMON.items || []).map(function (item) {
        return Object.assign({}, item, { source: item.source || 'common' });
      })
    );

  /* ------------------------------------------------------------------ *
   * Element refs
   * ------------------------------------------------------------------ */

  const el = {};
  [
    'storeChip',
    'storeName',
    'budgetChip',
    'budgetLabel',
    'menuBtn',
    'tripActual',
    'tripMore',
    'tripMoreCap',
    'weekText',
    'weekLeft',
    'weekBar',
    'main',
    'listCount',
    'listHint',
    'list',
    'empty',
    'doneBtn',
    'buyAgainBtn',
    'suggestions',
    'addForm',
    'nameInput',
    'priceInput',
    'addBtn',
    'scrim',
    'sheet',
    'toast',
    'historyView',
    'historyBack',
    'historyBody',
    'tripsTab',
    'pricesTab',
  ].forEach(function (id) {
    el[id] = document.getElementById(id);
  });
  el.weekBarFill = el.weekBar.querySelector('i');
  el.quickadd = document.querySelector('.quickadd');
  el.totalCard = document.querySelector('.total-card');
  el.app = document.getElementById('app');
  el.listHead = document.querySelector('.list-head');

  /* ------------------------------------------------------------------ *
   * State
   * ------------------------------------------------------------------ */

  let state = loadState();

  const ui = {
    sheetOpen: false,
    lastFocus: null,
    toastTimer: 0,
    picked: null,
    deferredPrompt: null,
    historyTab: 'trips',
    historyLastFocus: null,
    flashId: null,
    hasModalState: false,
    editingPriceId: null,
    rowEditMode: 'today',
  };

  function uid(prefix) {
    return (
      prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
    );
  }

  function numOrNull(value) {
    if (typeof value === 'number' && isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() !== '') {
      const n = Number(value);
      if (isFinite(n)) return n;
    }
    return null;
  }

  function newList(storeId, now) {
    return {
      id: uid('l'),
      storeId: storeId,
      createdAt: now || Date.now(),
      entries: [],
    };
  }

  function defaultState() {
    const store = { id: 'sm', name: 'SM Markets / Savemore' };
    return {
      version: 1,
      settings: { weekBudget: 1500, storeId: store.id, theme: 'light', boughtLast: false },
      stores: [store],
      history: [],
      trips: [],
      packs: {},
      units: {},
      migrations: { nameMerge: true },
      list: newList(store.id),
    };
  }

  function normalizePack(pack) {
    if (!pack || typeof pack !== 'object') return null;
    const perPack = numOrNull(pack.piecesPerPack);
    const perMeal = numOrNull(pack.piecesPerMeal);
    if (!(perPack > 0 && perMeal > 0)) return null;
    return {
      piecesPerPack: perPack,
      piecesPerMeal: perMeal,
      pricedPer:
        pack.pricedPer === 'piece' || pack.pricedPer === 'pack'
          ? pack.pricedPer
          : null,
    };
  }

  function normalizeTrip(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const endedAt = numOrNull(raw.endedAt);
    if (!(endedAt > 0)) return null;
    const items = Array.isArray(raw.items)
      ? raw.items
          .filter(function (item) {
            return item && String(item.name || '').trim();
          })
          .map(function (item) {
            const qtyRaw = Number(item.qty);
            const unit = item.unit ? String(item.unit) : null;
            const priceUnit = normalizePriceUnit(item.priceUnit);
            const isWeightMode =
              core.isWeightUnit(priceUnit) || (!priceUnit && core.isWeightUnit(unit));
            const qty = Number.isFinite(qtyRaw) && qtyRaw > 0
              ? Math.min(maxQtyFor(unit, priceUnit), qtyRaw)
              : 1;
            const price = numOrNull(item.price);
            const lineTotal =
              numOrNull(item.lineTotal) != null
                ? numOrNull(item.lineTotal)
                : price != null
                  ? core.round2(price * qty)
                  : null;
            return {
              name: core.plainName(String(item.name).trim()),
              price: price,
              qty: isWeightMode ? Math.round(qty * 1000) / 1000 : Math.round(qty),
              lineTotal: lineTotal,
              unit: unit,
              priceUnit: priceUnit,
            };
          })
      : [];
    const actualTotal = numOrNull(raw.actualTotal);
    const budget = numOrNull(raw.budget);
    return {
      id: raw.id ? String(raw.id) : uid('t'),
      storeId: raw.storeId ? String(raw.storeId) : null,
      startedAt: numOrNull(raw.startedAt) || endedAt,
      endedAt: endedAt,
      actualTotal: actualTotal != null ? Math.max(0, actualTotal) : 0,
      budget: budget != null ? Math.max(0, budget) : 0,
      boughtCount: numOrNull(raw.boughtCount) != null ? Math.max(0, Math.round(Number(raw.boughtCount))) : items.length,
      totalCount: numOrNull(raw.totalCount) != null ? Math.max(0, Math.round(Number(raw.totalCount))) : items.length,
      items: items,
    };
  }

  function canonicalWeightUnit(baseUnit) {
    return core.isWeightUnit(baseUnit) ? baseUnit : 'kg';
  }

  function normalizePriceUnit(rawPriceUnit) {
    if (core.isPieceUnit(rawPriceUnit)) return 'pc';
    if (core.isWeightUnit(rawPriceUnit)) {
      // Legacy per-gram entries display as per 100 g; stored prices stay per kg.
      const label = weightUnitLabel(rawPriceUnit);
      return label === 'g' ? '100g' : label;
    }
    return null;
  }

  function entryUnitBasis(entry) {
    if (!entry) return null;
    return core.unitBasisFor(entry.unit, entry.priceUnit);
  }

  function entryBasisFor(unit, priceUnit) {
    if (core.isPieceUnit(priceUnit)) return 'pc';
    if (core.isWeightUnit(priceUnit)) return 'weight';
    if (core.isPieceUnit(unit)) return 'pc';
    if (core.isWeightUnit(unit)) return 'weight';
    return unit ? 'base' : null;
  }

  function normalizeEntry(raw) {
    const name = core.plainName(String(raw && raw.name != null ? raw.name : '').trim());
    const unit = raw && raw.unit ? String(raw.unit) : unitForName(name);
    const priceUnit = normalizePriceUnit(raw && raw.priceUnit);
    const isWeightMode =
      core.isWeightUnit(priceUnit) || (!priceUnit && core.isWeightUnit(unit));
    const rawQty = raw && Number(raw.qty);
    const qty = Number.isFinite(rawQty) && rawQty > 0
      ? Math.min(maxQtyFor(unit, priceUnit), rawQty)
      : 1;
    return {
      id: raw && raw.id ? raw.id : uid('e'),
      name: name,
      key: core.keyOf(name),
      qty: isWeightMode ? Math.round(qty * 1000) / 1000 : Math.round(qty),
      unit: unit,
      priceUnit: priceUnit,
      est: numOrNull(raw && raw.est),
      estSource: (raw && raw.estSource) || null,
      actual: numOrNull(raw && raw.actual),
      checked: !!(raw && raw.checked),
      pack: normalizePack(raw && raw.pack),
    };
  }

  function sanitize(saved) {
    const fallback = defaultState();
    if (!saved || typeof saved !== 'object') return fallback;

    const stores =
      Array.isArray(saved.stores) && saved.stores.length
        ? saved.stores
            .filter(function (s) {
              return s && s.id && s.name;
            })
            .map(function (s) {
              return { id: String(s.id), name: String(s.name) };
            })
        : fallback.stores;

    const savedSettings =
      saved.settings && typeof saved.settings === 'object' ? saved.settings : {};
    const budget = numOrNull(savedSettings.weekBudget);
    const settings = {
      weekBudget: budget != null ? Math.max(0, budget) : fallback.settings.weekBudget,
      storeId: savedSettings.storeId || fallback.settings.storeId,
      theme: savedSettings.theme === 'dark' ? 'dark' : 'light',
      boughtLast: !!savedSettings.boughtLast,
    };
    if (!stores.some(function (s) { return s.id === settings.storeId; })) {
      settings.storeId = stores[0].id;
    }

    const packs = {};
    if (saved.packs && typeof saved.packs === 'object' && !Array.isArray(saved.packs)) {
      Object.keys(saved.packs).forEach(function (rawKey) {
        const key = core.keyOf(rawKey);
        const normalized = normalizePack(saved.packs[rawKey]);
        if (key && normalized) packs[key] = normalized;
      });
    }

    const units = {};
    if (saved.units && typeof saved.units === 'object' && !Array.isArray(saved.units)) {
      Object.keys(saved.units).forEach(function (rawStoreId) {
        const storeId = String(rawStoreId);
        if (!stores.some(function (s) { return s.id === storeId; })) return;
        const byKey = saved.units[rawStoreId];
        if (!byKey || typeof byKey !== 'object' || Array.isArray(byKey)) return;
        const clean = {};
        Object.keys(byKey).forEach(function (rawKey) {
          const key = core.keyOf(rawKey);
          const token = byKey[rawKey];
          if (
            key &&
            (token === 'pc' || token === 'kg' || token === '100g' || token === 'pack')
          ) {
            clean[key] = token;
          }
        });
        if (Object.keys(clean).length) units[storeId] = clean;
      });
    }

    const out = {
      version: 1,
      settings: settings,
      stores: stores,
      history: Array.isArray(saved.history)
        ? saved.history
            .filter(function (p) {
              return p && p.name && core.keyOf(p.name) && numOrNull(p.price) != null;
            })
            .map(function (p) {
              const name = core.plainName(String(p.name).trim());
              return {
                id: p.id || uid('h'),
                name: name,
                key: core.keyOf(name),
                storeId: p.storeId || null,
                price: Number(p.price),
                unitBasis:
                  p.unitBasis === 'weight' || p.unitBasis === 'pc'
                    ? p.unitBasis
                    : null,
                source: p.source || 'manual',
                at: numOrNull(p.at) || Date.now(),
              };
            })
            .sort(function (a, b) { return b.at - a.at; })
            .slice(0, MAX_HISTORY)
        : [],
      trips: Array.isArray(saved.trips)
        ? saved.trips
            .map(normalizeTrip)
            .filter(Boolean)
            .sort(function (a, b) { return b.endedAt - a.endedAt; })
            .slice(0, MAX_TRIPS)
        : [],
      packs: packs,
      units: units,
      list: null,
    };

    const list = saved.list && typeof saved.list === 'object' ? saved.list : null;
    if (list && Array.isArray(list.entries)) {
      out.list = {
        id: list.id || uid('l'),
        storeId: stores.some(function (s) { return s.id === list.storeId; })
          ? list.storeId
          : settings.storeId,
        createdAt: list.createdAt || Date.now(),
        entries: list.entries
          .filter(function (e) { return e && String(e.name || '').trim(); })
          .map(normalizeEntry),
      };
    } else {
      out.list = newList(settings.storeId);
    }

    const alreadyMigrated = !!(saved.migrations && saved.migrations.nameMerge);
    if (!alreadyMigrated) {
      const migrated = core.migrateItemData({
        history: out.history,
        entries: out.list.entries,
        packs: out.packs,
        units: out.units,
      });
      out.history = migrated.history;
      out.list.entries = migrated.entries;
      out.packs = migrated.packs;
      out.units = migrated.units;
    }
    out.migrations = Object.assign({}, saved.migrations || {}, { nameMerge: true });

    return out;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (!raw) return defaultState();
      return sanitize(JSON.parse(raw));
    } catch (err) {
      console.warn('Could not load saved data; starting fresh.', err);
      return defaultState();
    }
  }

  function save() {
    try {
      localStorage.setItem(DB_KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      console.warn('Could not save data.', err);
      toast('Could not save changes — storage may be full');
      return false;
    }
  }

  function applyTheme() {
    const theme = state.settings.theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#121511' : '#f4f2ec');
  }

  /* ------------------------------------------------------------------ *
   * Small helpers
   * ------------------------------------------------------------------ */

  function h(tag, props) {
    const node = document.createElement(tag);
    const p = props || {};
    Object.keys(p).forEach(function (key) {
      const value = p[key];
      if (value == null || value === false) return;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key === 'value') node.value = value;
      else if (key === 'checked') node.checked = !!value;
      else if (key === 'disabled') node.disabled = !!value;
      else if (key === 'style') node.setAttribute('style', value);
      else if (key.indexOf('on') === 0 && typeof value === 'function') {
        node.addEventListener(key.slice(2).toLowerCase(), value);
      } else if (value === true) node.setAttribute(key, '');
      else node.setAttribute(key, value);
    });
    for (let i = 2; i < arguments.length; i++) append(node, arguments[i]);
    return node;
  }

  function append(node, child) {
    if (child == null || child === false) return;
    if (Array.isArray(child)) {
      child.forEach(function (c) { append(node, c); });
      return;
    }
    node.appendChild(
      typeof child === 'string' || typeof child === 'number'
        ? document.createTextNode(String(child))
        : child
    );
  }

  function field(label, input) {
    return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), input);
  }

  function storeName(id) {
    const store = state.stores.find(function (s) { return s.id === id; });
    if (store) return store.name;
    return id ? 'Removed store' : 'No store';
  }

  function storeShort(id) {
    const name = storeName(id);
    return name.split('/')[0].trim() || name;
  }

  function currentStoreId() {
    return state.list.storeId;
  }

  function findEntry(id) {
    return state.list.entries.find(function (e) { return e.id === id; });
  }

  function icon(name, extraClass) {
    const span = h('span', { class: 'icon' + (extraClass ? ' ' + extraClass : '') });
    span.innerHTML = window.iconSvg(name);
    return span;
  }

  function hydrateStaticIcons(root) {
    (root || document).querySelectorAll('[data-icon]').forEach(function (node) {
      if (node.dataset.hydrated === '1') return;
      node.innerHTML = window.iconSvg(node.getAttribute('data-icon'));
      node.dataset.hydrated = '1';
    });
  }

  const CATEGORY_ICON = {
    eggs: 'egg',
    meat: 'meat',
    hotdog: 'hotdog',
    fish: 'fish',
    rice: 'rice',
    noodles: 'noodles',
    canned: 'can',
    vegetables: 'leaf',
    fruit: 'fruit',
    dairy: 'dairy',
    bread: 'bread',
    snacks: 'snack',
    drinks: 'drinks',
    condiments: 'condiments',
    household: 'household',
  };

  function categoryFor(name) {
    return core.itemCategory(name);
  }

  function itemIcon(name) {
    const category = categoryFor(name);
    if (category) {
      return h(
        'span',
        {
          class: 'item-icon cat cat-' + category,
          'aria-hidden': 'true',
        },
        icon(CATEGORY_ICON[category] || 'tag')
      );
    }
    return h(
      'span',
      {
        class: 'item-icon fallback c' + core.fallbackColorIndex(name, 6),
        'aria-hidden': 'true',
      },
      core.fallbackLetter(name)
    );
  }

  function unitForName(name) {
    const match = core.daMatch(name, CATALOG);
    if (match && match.unit) return match.unit;
    const k = core.keyOf(name);
    if (/(^| )eggs?( |$)|itlog/.test(k)) return 'pc';
    if (/pandesal|bread roll/.test(k)) return 'pc';
    if (/(hotdog|hot dog|sausage|longganisa|tocino|ham|nugget|siomai)/.test(k)) return 'pack';
    return null;
  }

  function isPieceUnit(unit) {
    return core.isPieceUnit(unit);
  }

  function isGramUnit(unit) {
    return core.weightGramsPerUnit(unit) === 1;
  }

  function priceDecimalsFor(unit) {
    return isGramUnit(unit) ? 3 : 2;
  }

  function isHundredGramUnit(unit) {
    return core.weightGramsPerUnit(unit) === 100;
  }

  function formatUnitMoney(n, unit) {
    return core.formatPeso(n, priceDecimalsFor(unit));
  }

  function formatQtyText(n) {
    const value = Number(n);
    if (!isFinite(value)) return '1';
    return String(Math.round(value * 1000) / 1000);
  }

  function maxQtyFor(unit, priceUnit) {
    if (core.isPieceUnit(priceUnit)) return 999;
    if (core.isWeightUnit(priceUnit)) {
      return core.weightGramsPerUnit(priceUnit) === 1 ? 1000000 : 1000;
    }
    if (core.isWeightUnit(unit)) {
      return core.weightGramsPerUnit(unit) === 1 ? 1000000 : 1000;
    }
    return 999;
  }

  function weightUnitLabel(unit) {
    if (isHundredGramUnit(unit)) return '100g';
    return isGramUnit(unit) ? 'g' : 'kg';
  }

  function isBaseUnit(unit) {
    return !!unit && !core.isWeightUnit(unit) && !core.isPieceUnit(unit);
  }

  function unitEachLabel(unit, pricedPer, priceUnit) {
    if (core.isPieceUnit(priceUnit)) return 'each';
    if (core.isWeightUnit(priceUnit)) return 'per ' + weightUnitLabel(priceUnit);
    if (pricedPer === 'piece') return 'each';
    if (pricedPer === 'pack') return 'each pack';
    if (!unit || isPieceUnit(unit)) return 'each';
    if (String(unit).toLowerCase() === 'kg' || String(unit).toLowerCase() === 'l') {
      return 'per ' + unit;
    }
    return 'each ' + unit;
  }

  function priceFieldLabel(checked) {
    return checked ? 'Actual price' : 'Price';
  }

  function catalogSourceLabel(type) {
    return core.catalogSourceLabel(type);
  }

  function formatMeals(n) {
    const rounded = Math.round(n * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  }

  function addPricePoint(name, key, storeId, price, at, unitBasis) {
    state.history = core.addHistory(
      state.history,
      {
        id: uid('h'),
        name: name,
        key: key || core.keyOf(name),
        storeId: storeId,
        price: price,
        unitBasis: unitBasis === 'weight' || unitBasis === 'pc' ? unitBasis : null,
        source: 'manual',
        at: at || Date.now(),
      },
      MAX_HISTORY
    );
  }

  function rememberPack(key, pack) {
    if (!key) return;
    if (!state.packs || typeof state.packs !== 'object') state.packs = {};
    const normalized = normalizePack(pack);
    if (normalized) state.packs[key] = normalized;
    else delete state.packs[key];
  }

  function unitTokenFor(priceUnit, baseUnit) {
    if (core.isPieceUnit(priceUnit)) return 'pc';
    if (core.isWeightUnit(priceUnit)) {
      return weightUnitLabel(priceUnit) === '100g' ? '100g' : 'kg';
    }
    if (isBaseUnit(baseUnit)) return 'pack';
    if (core.isWeightUnit(baseUnit)) return 'kg';
    if (core.isPieceUnit(baseUnit) || !baseUnit) return 'pc';
    return 'pack';
  }

  function priceUnitForToken(token, baseUnit) {
    if (token === 'pc') return 'pc';
    if (token === '100g') return '100g';
    if (token === 'kg') return 'kg';
    if (token === 'pack') {
      if (isBaseUnit(baseUnit)) return null;
      return core.isWeightUnit(baseUnit) ? 'kg' : 'pc';
    }
    return null;
  }

  function rememberedUnitToken(key, storeId) {
    if (!key || !storeId) return null;
    const byKey = state.units && state.units[storeId];
    return byKey && byKey[key] ? byKey[key] : null;
  }

  function rememberUnitToken(key, storeId, priceUnit, baseUnit) {
    if (!key || !storeId) return;
    if (!state.units || typeof state.units !== 'object') state.units = {};
    if (!state.units[storeId]) state.units[storeId] = {};
    state.units[storeId][key] = unitTokenFor(priceUnit, baseUnit);
  }

  function isSourceStale(source) {
    return !!(source && source.at && core.isStale(source.at));
  }

  function isEntryStale(entry) {
    return !!(entry && !entry.checked && entry.est != null && isSourceStale(entry.estSource));
  }

  /* ------------------------------------------------------------------ *
   * Rendering
   * ------------------------------------------------------------------ */

  function render() {
    const totals = core.totals(state.list.entries);
    renderHeader(totals);
    renderList(totals);
    if (!el.suggestions.hidden) renderSuggestions();
  }

  function renderHeader(totals) {
    const budget = Number(state.settings.weekBudget) || 0;
    el.storeName.textContent = storeName(currentStoreId());
    el.budgetLabel.textContent =
      budget > 0 ? 'Week ' + core.formatPeso(budget) : 'Set budget';

    el.tripActual.textContent = core.formatPeso(totals.actual);

    if (totals.est > 0) {
      el.tripMore.textContent = '+ ' + core.formatPeso(totals.est);
      el.tripMoreCap.textContent = 'up to more';
      el.tripMore.classList.remove('warn');
    } else if (totals.unpriced > 0) {
      el.tripMore.textContent = totals.unpriced + ' unpriced';
      el.tripMoreCap.textContent = 'add a price';
      el.tripMore.classList.add('warn');
    } else {
      el.tripMore.textContent = '—';
      el.tripMoreCap.textContent = totals.total ? 'all priced' : 'up to more';
      el.tripMore.classList.remove('warn');
    }

    const weekStart = core.startOfWeek(Date.now(), 1);
    const snackTotal = core.snackWeekTotal({
      trips: state.trips,
      entries: state.list.entries,
      weekStart: weekStart,
    });
    const week = core.weekTotals({
      trips: state.trips,
      entries: state.list.entries,
      weekStart: weekStart,
      budget: budget,
    });

    if (budget > 0) {
      el.weekText.textContent =
        'Week ' + core.formatPeso(week.spent) + ' of ' + core.formatPeso(budget);
      const left = week.left;
      el.weekLeft.textContent =
        left >= 0 ? core.formatPeso(left) + ' left' : core.formatPeso(-left) + ' over';
      el.weekLeft.classList.toggle('over', left < 0);
      el.weekBar.hidden = false;
      el.weekBarFill.style.width =
        Math.max(0, Math.min(1, week.ratio)) * 100 + '%';
      el.weekBar.classList.toggle('near', week.ratio >= 0.8 && week.ratio <= 1);
      el.weekBar.classList.toggle('over', week.ratio > 1);
      el.weekBar.setAttribute(
        'aria-label',
        'Week budget ' +
          core.formatPeso(budget) +
          ', ' +
          core.formatPeso(week.projected) +
          ' planned'
      );
    } else {
      el.weekText.textContent = 'Set a weekly budget to track the week';
      el.weekLeft.textContent = '';
      el.weekLeft.classList.remove('over');
      el.weekBar.hidden = true;
    }

    const spoken = ['Spent ' + core.formatPeso(totals.actual) + ' this trip'];
    if (totals.est > 0) spoken.push('up to ' + core.formatPeso(totals.est) + ' more');
    if (totals.unpriced > 0) spoken.push(totals.unpriced + ' unpriced');
    if (budget > 0) {
      spoken.push('Week ' + core.formatPeso(week.spent) + ' of ' + core.formatPeso(budget));
      spoken.push(
        week.left >= 0
          ? core.formatPeso(week.left) + ' left'
          : core.formatPeso(-week.left) + ' over'
      );
    }
    el.totalCard.setAttribute('aria-label', spoken.join('. '));
  }

  function renderList(totals) {
    const entries = state.list.entries;
    const boughtLast = !!(state.settings && state.settings.boughtLast);
    const ordered = boughtLast
      ? entries.filter(function (e) { return !e.checked; }).concat(
          entries.filter(function (e) { return e.checked; })
        )
      : entries;

    el.list.textContent = '';
    ordered.forEach(function (entry) {
      el.list.appendChild(rowFor(entry));
    });
    ui.flashId = null;

    el.empty.hidden = entries.length > 0;
    el.doneBtn.hidden = entries.length === 0;

    const lastTrip = core.latestTrip(state.trips);
    const canBuyAgain = !!(
      lastTrip &&
      Array.isArray(lastTrip.items) &&
      lastTrip.items.length
    );
    el.buyAgainBtn.hidden = !canBuyAgain;

    el.listCount.textContent =
      entries.length === 1 ? '1 item' : entries.length + ' items';

    el.listHint.textContent = '';
    const hints = [];
    if (entries.length > 0 && totals.checkedCount === 0) {
      hints.push('tap icon to mark bought');
    } else {
      if (totals.unpriced > 0) {
        hints.push(totals.unpriced + ' unpriced');
      } else {
        hints.push('price is optional');
      }
      if (totals.checkedCount > 0) hints.push(totals.checkedCount + ' bought');
    }
    el.listHint.appendChild(document.createTextNode(hints.join(' · ')));

    if (totals.checkedCount > 0 && totals.checkedCount < entries.length) {
      const sortBtn = h(
        'button',
        {
          class: 'sort-toggle' + (boughtLast ? ' on' : ''),
          type: 'button',
          'aria-pressed': boughtLast ? 'true' : 'false',
        },
        boughtLast ? 'Bought: bottom' : 'Move bought down'
      );
      sortBtn.addEventListener('click', function () {
        state.settings.boughtLast = !state.settings.boughtLast;
        save();
        render();
      });
      el.listHint.appendChild(sortBtn);
    }
  }

  function priceDisplayFor(entry) {
    const priceUnit = normalizePriceUnit(entry.priceUnit);
    const weightDisplay = core.isWeightUnit(priceUnit)
      ? priceUnit
      : !priceUnit && core.isWeightUnit(entry.unit)
        ? entry.unit
        : null;
    const weightBase = weightDisplay ? canonicalWeightUnit(entry.unit) : null;
    const unitPrice = core.entryPrice(entry);
    const shownUnitPrice =
      weightDisplay && unitPrice != null
        ? core.convertPriceUnit(unitPrice, weightBase, weightDisplay)
        : unitPrice;
    return {
      priceUnit: priceUnit,
      weightDisplay: weightDisplay,
      weightBase: weightBase,
      unitPrice: unitPrice,
      shownUnitPrice: shownUnitPrice,
    };
  }

  function rowFor(entry) {
    const line = core.entryLinePrice(entry);
    const stale = isEntryStale(entry);
    const flash = ui.flashId === entry.id;
    const editing = ui.editingPriceId === entry.id;
    const row = h('li', {
      class:
        'row' +
        (entry.checked ? ' checked' : '') +
        (stale ? ' stale' : '') +
        (flash ? ' flash' : '') +
        (editing ? ' has-edit' : ''),
      'data-id': entry.id,
    });
    row.appendChild(
      h(
        'button',
        {
          class: 'check',
          type: 'button',
          'aria-label':
            (entry.checked ? 'Mark not bought: ' : 'Mark bought: ') + entry.name,
          'aria-pressed': entry.checked ? 'true' : 'false',
        },
        entry.checked
          ? icon('check')
          : [
              itemIcon(entry.name),
              h(
                'span',
                { class: 'check-badge', 'aria-hidden': 'true' },
                icon('check')
              ),
            ]
      )
    );
    row.appendChild(
      h(
        'button',
        { class: 'row-main', type: 'button' },
        h('span', { class: 'name' }, entry.name),
        h('span', { class: 'meta' }, metaFor(entry))
      )
    );
    row.appendChild(
      h(
        'button',
        {
          class: 'price' + (line == null ? ' unpriced' : '') + (stale ? ' stale' : ''),
          type: 'button',
          'aria-label':
            (editing ? 'Finish price for ' : 'Edit price for ') + entry.name,
          'aria-expanded': editing ? 'true' : 'false',
        },
        line == null ? 'Set price' : core.formatPeso(line)
      )
    );
    row.appendChild(
      h(
        'button',
        {
          class: 'more-btn',
          type: 'button',
          'aria-label': 'More actions for ' + entry.name,
        },
        icon('menu')
      )
    );
    if (editing) {
      const editor = rowPriceEditor(entry);
      row.appendChild(editor.wrap);
      row._commitRowPrice = editor.commit;
    }
    return row;
  }

  /*
   * Inline row price editor. Tapping ± or pressing Enter / leaving the field
   * commits once, defaulting to "Just today" so the saved normal price is not
   * overwritten by accident. "New normal" is an explicit opt-in.
   */
  function rowPriceEditor(entry) {
    const info = priceDisplayFor(entry);
    const decimals = priceDecimalsFor(
      info.weightDisplay || info.priceUnit || entry.unit
    );
    const input = h('input', {
      class: 'row-price-input',
      type: 'text',
      inputmode: 'decimal',
      value: info.shownUnitPrice == null ? '' : String(info.shownUnitPrice),
      'aria-label': priceFieldLabel(entry.checked) + ' for ' + entry.name,
      autocomplete: 'off',
    });
    const minusBtn = h(
      'button',
      {
        class: 'row-step',
        type: 'button',
        'aria-label': 'Decrease price for ' + entry.name,
      },
      icon('minus')
    );
    const plusBtn = h(
      'button',
      {
        class: 'row-step',
        type: 'button',
        'aria-label': 'Increase price for ' + entry.name,
      },
      icon('plus')
    );

    let mode = ui.rowEditMode === 'normal' ? 'normal' : 'today';
    let done = false;

    const todayBtn = h(
      'button',
      {
        class: 'row-mode-btn' + (mode === 'today' ? ' on' : ''),
        type: 'button',
        'aria-pressed': mode === 'today' ? 'true' : 'false',
      },
      'Just today'
    );
    const normalBtn = h(
      'button',
      {
        class: 'row-mode-btn' + (mode === 'normal' ? ' on' : ''),
        type: 'button',
        'aria-pressed': mode === 'normal' ? 'true' : 'false',
      },
      'Save as new normal'
    );
    function paintMode() {
      todayBtn.classList.toggle('on', mode === 'today');
      normalBtn.classList.toggle('on', mode === 'normal');
      todayBtn.setAttribute('aria-pressed', mode === 'today' ? 'true' : 'false');
      normalBtn.setAttribute('aria-pressed', mode === 'normal' ? 'true' : 'false');
    }
    todayBtn.addEventListener('click', function () {
      mode = 'today';
      ui.rowEditMode = 'today';
      paintMode();
    });
    normalBtn.addEventListener('click', function () {
      mode = 'normal';
      ui.rowEditMode = 'normal';
      paintMode();
    });

    function canonicalPrice(displayed) {
      if (displayed == null) return null;
      return core.round2(
        info.weightDisplay
          ? core.convertPriceUnit(displayed, info.weightDisplay, info.weightBase)
          : displayed
      );
    }

    function commit(keepEditing) {
      if (done) return;
      const raw = String(input.value || '').trim();
      const displayed = raw === '' ? null : core.parsePrice(raw, decimals);
      if (raw !== '' && displayed == null) {
        input.classList.add('invalid');
        input.focus();
        return;
      }
      done = true;
      const price = canonicalPrice(displayed);
      const result = core.rowPriceEdit(entry, price, {
        mode: mode,
        storeId: currentStoreId(),
      });
      Object.assign(entry, result.entry);
      if (result.historyPoint) {
        state.history = core.addHistory(
          state.history,
          Object.assign({ id: uid('h') }, result.historyPoint),
          MAX_HISTORY
        );
      }
      if (price != null) {
        rememberUnitToken(entry.key, currentStoreId(), entry.priceUnit, entry.unit);
      }
      ui.editingPriceId = keepEditing ? entry.id : null;
      ui.rowEditMode = keepEditing ? mode : 'today';
      save();
      render();
    }

    function nudge(delta) {
      const current = core.parsePrice(input.value, decimals);
      const next = core.stepPrice(current == null ? 0 : current, delta, decimals);
      input.value = String(next);
      input.classList.remove('invalid');
      commit(true);
    }

    minusBtn.addEventListener('click', function () { nudge(-1); });
    plusBtn.addEventListener('click', function () { nudge(1); });
    [minusBtn, plusBtn, todayBtn, normalBtn].forEach(function (button) {
      // Keep focus in the input so tapping controls does not commit first.
      button.addEventListener('mousedown', function (ev) { ev.preventDefault(); });
    });

    input.addEventListener('input', function () {
      input.classList.remove('invalid');
    });
    input.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        commit(false);
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        done = true;
        ui.editingPriceId = null;
        ui.rowEditMode = 'today';
        render();
      }
    });
    input.addEventListener('blur', function (ev) {
      if (ev.relatedTarget && wrap.contains(ev.relatedTarget)) return;
      commit(false);
    });

    const wrap = h(
      'div',
      {
        class: 'row-price-edit',
        role: 'group',
        'aria-label': 'Quick price for ' + entry.name,
      },
      minusBtn,
      input,
      plusBtn,
      entry.checked
        ? null
        : h('div', { class: 'row-price-mode' }, todayBtn, normalBtn)
    );

    return { wrap: wrap, commit: commit, input: input };
  }

  function startRowPriceEdit(id) {
    ui.editingPriceId = id;
    ui.rowEditMode = 'today';
    render();
    requestAnimationFrame(function () {
      const row = el.list.querySelector('[data-id="' + id + '"]');
      const input = row && row.querySelector('.row-price-input');
      if (input) {
        input.focus({ preventScroll: true });
        input.select();
      }
    });
  }

  function buyAgain() {
    const plan = core.buyAgainPlan({
      trips: state.trips,
      entries: state.list.entries,
    });
    if (!plan.trip) {
      toast('No finished trips yet');
      return;
    }
    if (!plan.items.length) {
      toast('Items from your last trip are already on your list');
      return;
    }
    const tripStore = plan.trip.storeId || currentStoreId();
    const now = Date.now();
    plan.items.forEach(function (item) {
      const unit = item.unit || unitForName(item.name);
      const priceUnit = normalizePriceUnit(item.priceUnit);
      const isWeightMode =
        core.isWeightUnit(priceUnit) || (!priceUnit && core.isWeightUnit(unit));
      const qty = isWeightMode
        ? Math.min(maxQtyFor(unit, priceUnit), item.qty)
        : Math.min(999, Math.max(1, Math.round(item.qty)));
      const price = item.price == null ? null : Number(item.price);
      const rememberedPack =
        state.packs && state.packs[item.key] ? normalizePack(state.packs[item.key]) : null;
      state.list.entries.push({
        id: uid('e'),
        name: item.name,
        key: item.key,
        qty: qty,
        unit: unit,
        priceUnit: priceUnit,
        est: price,
        estSource:
          price != null
            ? { type: 'store', at: plan.trip.endedAt || now, storeId: tripStore }
            : null,
        actual: null,
        checked: false,
        pack: rememberedPack,
      });
      rememberUnitToken(item.key, currentStoreId(), priceUnit, unit);
    });
    save();
    render();
    toast(
      'Added ' +
        plan.items.length +
        ' item' +
        (plan.items.length === 1 ? '' : 's') +
        ' from your last trip'
    );
  }

  function metaFor(entry) {
    const bits = [];
    const unitPrice = core.entryPrice(entry);
    const qty = Number(entry.qty) > 0 ? Number(entry.qty) : 1;
    const priceUnit = normalizePriceUnit(entry.priceUnit);
    const weightDisplay = core.isWeightUnit(priceUnit)
      ? priceUnit
      : !priceUnit && core.isWeightUnit(entry.unit)
        ? entry.unit
        : null;
    const weightBase = weightDisplay ? canonicalWeightUnit(entry.unit) : null;
    const shownQty = weightDisplay
      ? core.convertQtyUnit(qty, weightBase, weightDisplay)
      : qty;
    const shownUnitPrice = weightDisplay
      ? core.convertPriceUnit(unitPrice, weightBase, weightDisplay)
      : unitPrice;
    if (shownQty !== 1) {
      bits.push(
        '×' +
          formatQtyText(shownQty) +
          (shownUnitPrice != null
            ? ' · ' +
              formatUnitMoney(shownUnitPrice, weightDisplay || priceUnit || entry.unit) +
              ' ' +
              unitEachLabel(entry.unit, entry.pack && entry.pack.pricedPer, priceUnit)
            : '')
      );
    } else if (core.isPieceUnit(priceUnit)) {
      bits.push('each');
    } else if (core.isWeightUnit(priceUnit)) {
      bits.push('per ' + weightUnitLabel(priceUnit));
    }
    if (entry.checked) {
      if (entry.actual != null) bits.push('bought · actual');
      else if (entry.est != null) bits.push('bought · estimate');
      else bits.push('bought · unpriced');
    } else if (entry.est == null) {
      bits.push('no price yet');
    } else {
      const source = entry.estSource;
      if (!source) bits.push('price set');
      else if (source.type === 'store') {
        bits.push(
          'your price · ' +
            storeShort(source.storeId) +
            (source.at ? ' · ' + core.relativeAge(source.at) : '')
        );
      } else if (source.type === 'high') {
        bits.push(
          (source.count === 1 ? 'your last price' : 'your high of ' + (source.count || 3)) +
            (source.at ? ' · ' + core.relativeAge(source.at) : '')
        );
      } else if (source.type === 'da' || source.type === 'common') {
        bits.push(catalogSourceLabel(source.type));
      } else if (source.type === 'typed') {
        bits.push(source.at ? 'you typed · ' + core.relativeAge(source.at) : 'you typed');
      } else if (source.type === 'today') {
        bits.push(source.at ? 'adjusted ' + core.relativeAge(source.at) : 'adjusted today');
      } else {
        bits.push('price set');
      }
      if (isSourceStale(source)) bits.push('old price');
    }

    if (entry.pack) {
      const meal = core.mealCostForEntry({
        unitPrice: core.entryPrice(entry),
        unit: core.isPieceUnit(priceUnit) ? 'pc' : entry.unit,
        pricedPer: entry.pack.pricedPer,
        piecesPerPack: entry.pack.piecesPerPack,
        piecesPerMeal: entry.pack.piecesPerMeal,
      });
      if (meal) bits.push(core.formatPeso(meal.cost) + '/meal');
    }

    return bits.join(' · ');
  }

  /* ------------------------------------------------------------------ *
   * Suggestions
   * ------------------------------------------------------------------ */

  function suggestionMeta(item) {
    const source = item.source;
    if (!source) return core.suggestionMetaText({ packSize: item.packSize });
    return core.suggestionMetaText({
      source: source,
      packSize: item.packSize,
      now: item.now,
    });
  }

  function suggestionEffectiveUnit(parsed, item) {
    if (parsed.weightHint) {
      return parsed.weightHint === 'g' ? '100g' : 'kg';
    }
    const itemUnit = unitForName(item.name);
    if (parsed.explicitPiece) return 'pc';
    if (
      parsed.pieceHint &&
      (!itemUnit || core.isWeightUnit(itemUnit) || core.isPieceUnit(itemUnit))
    ) {
      return 'pc';
    }
    const remembered = rememberedUnitToken(
      item.matchKey || core.keyOf(item.key || item.name),
      currentStoreId()
    );
    if (!remembered) return null;
    const unit = priceUnitForToken(remembered, itemUnit);
    return unit == null ? 'pack' : unit;
  }

  function suggestionBasis(unit) {
    if (unit === 'pc') return 'pc';
    if (unit === 'kg' || unit === '100g') return 'weight';
    if (unit === 'pack') return 'base';
    return null;
  }

  function suggestionUnitTag(unit, item) {
    if (unit === 'pc') return 'per pc';
    if (unit === 'kg' || unit === '100g') return 'per ' + unit;
    if (unit === 'pack') {
      const native = unitForName(item.name);
      return 'per ' + (String(native || 'pack').toLowerCase() === 'pack' ? 'pack' : native);
    }
    return '';
  }

  function renderSuggestions() {
    const raw = el.nameInput.value.trim();
    const parsed = core.parseQuickAdd(raw);
    const query = parsed.name;
    const excludeKeys = state.list.entries.map(function (e) { return e.key; });
    const unitBasis = parsed.weightHint
      ? 'weight'
      : parsed.explicitPiece
        ? 'pc'
        : null;
    const items = query
      ? core.suggest({
          query: query,
          history: state.history,
          catalogItems: CATALOG,
          storeId: currentStoreId(),
          excludeKeys: excludeKeys,
          limit: 6,
          unitBasis: unitBasis,
        })
      : core.frequentSuggestions({
          history: state.history,
          catalogItems: CATALOG,
          storeId: currentStoreId(),
          excludeKeys: excludeKeys,
          limit: 5,
        });

    el.suggestions.textContent = '';
    if (!items.length) {
      hideSuggestions();
      return;
    }

    if (!query) {
      el.suggestions.appendChild(h('div', { class: 'sugg-head' }, 'Frequent items'));
    }

    items.forEach(function (item) {
      const effectiveUnit = suggestionEffectiveUnit(parsed, item);
      const basis = suggestionBasis(effectiveUnit);
      let canonicalPrice = item.price;
      let source = item.source;
      if (basis) {
        const est = core.estimateFor({
          name: item.name,
          storeId: currentStoreId(),
          history: state.history,
          catalogItems: CATALOG,
          unitBasis: basis,
        });
        canonicalPrice = est.price;
        source = est.source;
      }
      const displayPrice =
        canonicalPrice == null
          ? null
          : effectiveUnit === '100g'
            ? core.convertPriceUnit(canonicalPrice, 'kg', '100g')
            : canonicalPrice;
      const stale = isSourceStale(source);
      const unitTag = suggestionUnitTag(effectiveUnit, item);
      const suggestion = {
        key: core.keyOf(item.name),
        name: item.name,
        canonicalPrice: canonicalPrice,
        displayPrice: displayPrice,
        source: source,
      };
      const button = h(
        'button',
        { class: 'suggestion', type: 'button' },
        itemIcon(item.name),
        h(
          'span',
          { class: 'sugg-main' },
          h('span', { class: 'sugg-name' }, item.name),
          h(
            'span',
            { class: 'sugg-meta' + (stale ? ' stale' : '') },
            suggestionMeta({
              source: source,
              packSize: item.packSize,
            }) +
              (unitTag ? ' · ' + unitTag : '') +
              (stale ? ' · old' : '')
          )
        ),
        h(
          'span',
          { class: 'sugg-price' + (stale ? ' stale' : '') },
          displayPrice == null
            ? '—'
            : effectiveUnit === '100g'
              ? formatUnitMoney(displayPrice, '100g')
              : core.formatPeso(displayPrice)
        )
      );
      button.addEventListener('click', function () { pickSuggestion(suggestion, parsed); });
      el.suggestions.appendChild(button);
    });

    el.suggestions.hidden = false;
  }

  function pickSuggestion(item, parsed) {
    const info = parsed || core.parseQuickAdd(el.nameInput.value);
    let formattedName = item.name;
    if (info.weightHint === 'g') {
      if (info.qty !== 1) {
        formattedName = formatQtyText(core.convertQtyUnit(info.qty, 'kg', 'g')) + 'g ' + item.name;
      } else {
        formattedName = item.name + ' g';
      }
    } else if (info.weightHint === 'kg') {
      formattedName = info.qty !== 1 ? formatQtyText(info.qty) + ' kg ' + item.name : item.name + ' kg';
    } else if (info.pieceHint) {
      const qtyPrefix = info.qty > 1 ? info.qty + ' ' : '';
      const pcSuffix = info.explicitPiece && info.qty === 1 ? ' pc' : '';
      formattedName = qtyPrefix + item.name + pcSuffix;
    }
    el.nameInput.value = formattedName;
    el.priceInput.value =
      item.displayPrice == null ? '' : String(item.displayPrice);
    ui.picked =
      item.displayPrice == null
        ? null
        : {
            key: item.key,
            price: item.displayPrice,
            canonicalPrice: item.canonicalPrice,
            source: item.source,
          };
    hideSuggestions();
    el.priceInput.focus();
    el.priceInput.select();
  }

  function hideSuggestions() {
    el.suggestions.hidden = true;
    el.suggestions.textContent = '';
  }

  /* ------------------------------------------------------------------ *
   * Add item
   * ------------------------------------------------------------------ */

  function addFromInputs() {
    const parsed = core.parseQuickAdd(el.nameInput.value);
    const name = core.plainName(parsed.name);
    if (!name) {
      el.nameInput.focus();
      return;
    }

    const key = core.keyOf(name);
    const unit = unitForName(name);
    let priceUnit = null;
    if (parsed.weightHint) {
      // A "500g" hint is a quantity hint; price it per 100 g.
      priceUnit = normalizePriceUnit(parsed.weightHint);
    } else if (parsed.explicitPiece) {
      priceUnit = 'pc';
    } else if (
      parsed.pieceHint &&
      (!unit || core.isWeightUnit(unit) || core.isPieceUnit(unit))
    ) {
      priceUnit = 'pc';
    } else {
      const remembered = rememberedUnitToken(key, currentStoreId());
      if (remembered) priceUnit = priceUnitForToken(remembered, unit);
    }

    const isWeightMode = core.isWeightUnit(priceUnit) || (!priceUnit && core.isWeightUnit(unit));
    const targetBasis = entryBasisFor(unit, priceUnit);
    const addQty = isWeightMode
      ? Math.min(maxQtyFor(unit, priceUnit), parsed.qty > 0 ? parsed.qty : 1)
      : Math.min(maxQtyFor(unit, priceUnit), Math.max(1, Math.round(parsed.qty)));
    const typed = core.parsePrice(
      el.priceInput.value,
      priceDecimalsFor(priceUnit || unit)
    );
    const canonicalTyped =
      typed == null
        ? null
        : core.isWeightUnit(priceUnit)
          ? core.round2(
              core.convertPriceUnit(typed, priceUnit, canonicalWeightUnit(unit))
            )
          : typed;
    const existing = key
      ? state.list.entries.find(function (e) {
          return (
            e.key === key &&
            !e.checked &&
            entryBasisFor(e.unit, e.priceUnit) === targetBasis
          );
        })
      : null;

    if (existing) {
      existing.qty = Math.min(
        maxQtyFor(existing.unit, existing.priceUnit),
        (Number(existing.qty) || 1) + addQty
      );
      if (
        canonicalTyped != null &&
        !(ui.picked && ui.picked.key === key && ui.picked.price === typed)
      ) {
        existing.est = canonicalTyped;
        existing.estSource = { type: 'typed', at: Date.now() };
      }
      ui.flashId = existing.id;
      save();
      el.nameInput.value = '';
      el.priceInput.value = '';
      ui.picked = null;
      hideSuggestions();
      render();
      el.nameInput.focus();
      requestAnimationFrame(function () {
        const row = el.list.querySelector('[data-id="' + existing.id + '"]');
        if (row) row.scrollIntoView({ block: 'nearest' });
      });
      const existingDisplayQty = core.isWeightUnit(existing.priceUnit)
        ? core.convertQtyUnit(
            existing.qty,
            canonicalWeightUnit(existing.unit),
            existing.priceUnit
          )
        : existing.qty;
      toast(
        'Updated ' +
          existing.name +
          ' (×' +
          formatQtyText(existingDisplayQty) +
          (core.isWeightUnit(existing.priceUnit) ? ' ' + existing.priceUnit : '') +
          ')'
      );
      return;
    }

    let est = null;
    let source = null;

    if (canonicalTyped != null) {
      est = canonicalTyped;
      if (ui.picked && ui.picked.key === key && ui.picked.price === typed) {
        source = ui.picked.source;
      } else {
        source = { type: 'typed', at: Date.now() };
      }
    } else {
      const found = core.estimateFor({
        name: name,
        storeId: currentStoreId(),
        history: state.history,
        catalogItems: CATALOG,
        unitBasis: targetBasis,
      });
      est = found.price;
      source = found.source;
    }

    const rememberedPack =
      key && state.packs && state.packs[key] ? normalizePack(state.packs[key]) : null;
    const entry = {
      id: uid('e'),
      name: name,
      key: key,
      qty: addQty,
      unit: unit,
      priceUnit: priceUnit,
      est: est,
      estSource: source,
      actual: null,
      checked: false,
      pack: rememberedPack,
    };
    state.list.entries.push(entry);
    rememberUnitToken(key, currentStoreId(), entry.priceUnit, entry.unit);
    ui.flashId = entry.id;
    save();

    el.nameInput.value = '';
    el.priceInput.value = '';
    ui.picked = null;
    hideSuggestions();
    render();
    el.nameInput.focus();

    requestAnimationFrame(function () {
      const row = el.list.querySelector('[data-id="' + entry.id + '"]');
      if (row) row.scrollIntoView({ block: 'nearest' });
    });
  }

  /* ------------------------------------------------------------------ *
   * Row actions
   * ------------------------------------------------------------------ */

  function toggleChecked(id) {
    const entry = findEntry(id);
    if (!entry) return;

    if (!entry.checked) {
      entry.checked = true;
      if (entry.actual == null && entry.est != null) entry.actual = entry.est;
    } else {
      entry.checked = false;
      if (entry.actual != null) {
        entry.est = entry.actual;
        entry.estSource = { type: 'today', at: Date.now() };
        entry.actual = null;
      }
    }
    save();
    render();
  }

  function moveEntry(id, direction) {
    const list = state.list.entries;
    const index = list.findIndex(function (e) { return e.id === id; });
    const target = index + direction;
    if (index < 0 || target < 0 || target >= list.length) return;
    const tmp = list[index];
    list[index] = list[target];
    list[target] = tmp;
    save();
    render();
    closeSheet();
  }

  function deleteEntry(id) {
    const index = state.list.entries.findIndex(function (e) { return e.id === id; });
    if (index < 0) return;
    const removed = state.list.entries.splice(index, 1)[0];
    save();
    render();
    closeSheet();
    toast('Removed ' + removed.name, 'Undo', function () {
      state.list.entries.splice(Math.min(index, state.list.entries.length), 0, removed);
      ui.flashId = removed.id;
      save();
      render();
    });
  }

  /* ------------------------------------------------------------------ *
   * Modal history & Sheets
   * ------------------------------------------------------------------ */

  function pushModalState() {
    if (ui.hasModalState) return;
    if (!window.history || typeof window.history.pushState !== 'function') return;
    try {
      window.history.pushState({ groceryModal: true }, '');
      ui.hasModalState = true;
    } catch (err) {
      /* ignore */
    }
  }

  function popModalState() {
    if (!ui.hasModalState) return;
    ui.hasModalState = false;
    if (window.history && window.history.state && window.history.state.groceryModal) {
      try {
        window.history.back();
      } catch (err) {
        /* ignore */
      }
    }
  }

  function syncBackgroundHidden() {
    if (!el.app) return;
    const covered = ui.sheetOpen || !el.historyView.hidden;
    el.app.setAttribute('aria-hidden', covered ? 'true' : 'false');
  }

  function focusableIn(container) {
    return Array.prototype.slice
      .call(
        container.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [href], [tabindex]:not([tabindex="-1"])'
        )
      )
      .filter(function (node) {
        return node.offsetParent !== null || node.getClientRects().length > 0;
      });
  }

  function openSheet(content) {
    hideSuggestions();
    if (!ui.sheetOpen) {
      ui.lastFocus = document.activeElement;
      pushModalState();
    }
    ui.sheetOpen = true;
    el.sheet.textContent = '';
    el.sheet.appendChild(content);
    const titleNode = el.sheet.querySelector('.sheet-title');
    if (titleNode) {
      titleNode.id = 'sheetTitle';
      el.sheet.setAttribute('aria-labelledby', 'sheetTitle');
      el.sheet.removeAttribute('aria-label');
    } else {
      el.sheet.removeAttribute('aria-labelledby');
      el.sheet.setAttribute('aria-label', 'Details');
    }
    el.sheet.hidden = false;
    el.scrim.hidden = false;
    document.body.style.overflow = 'hidden';
    syncBackgroundHidden();
    requestAnimationFrame(function () {
      const target =
        el.sheet.querySelector('[data-autofocus]') ||
        el.sheet.querySelector('input, button');
      if (target) target.focus({ preventScroll: true });
    });
  }

  function closeSheet(options) {
    if (!ui.sheetOpen) return;
    const opts = options || {};
    ui.sheetOpen = false;
    el.sheet.hidden = true;
    el.sheet.textContent = '';
    el.scrim.hidden = true;
    if (el.historyView.hidden) {
      document.body.style.overflow = '';
      if (!opts.fromPop && !opts.keepModalState) popModalState();
    }
    syncBackgroundHidden();
    const back = ui.lastFocus;
    ui.lastFocus = null;
    if (!opts.skipRestoreFocus && back && document.contains(back)) {
      back.focus({ preventScroll: true });
    }
  }

  function sheetHead(title, subtitle) {
    const wrap = h('div', { class: 'sheet-head' },
      h('div', {},
        h('h2', { class: 'sheet-title' }, title),
        subtitle ? h('p', { class: 'sheet-sub', style: 'margin:3px 0 0' }, subtitle) : null
      ),
      h(
        'button',
        { class: 'close-btn', type: 'button', 'aria-label': 'Close', onclick: closeSheet },
        icon('close')
      )
    );
    return wrap;
  }

  function menuButton(label, sub, onClick, disabled, extraClass, iconName) {
    const button = h(
      'button',
      {
        class: 'menu-item' + (extraClass ? ' ' + extraClass : ''),
        type: 'button',
        disabled: !!disabled,
        onclick: onClick,
      },
      h(
        'span',
        { class: 'menu-main' },
        icon(iconName || 'tag'),
        h(
          'span',
          { class: 'menu-text' },
          h('span', { class: 'menu-label' }, label),
          sub ? h('span', { class: 'sub' }, sub) : null
        )
      )
    );
    return button;
  }

  /* ------------------------------------------------------------------ *
   * Item editor
   * ------------------------------------------------------------------ */

  function sourceText(entry) {
    if (entry.checked) {
      if (entry.actual != null) return 'Checked off. This is the price you actually paid for each.';
      if (entry.est != null) return 'Checked off. Using the estimate as the actual price each.';
      return 'Checked off. Add the actual price if you know it.';
    }
    if (entry.est == null) return 'No estimate yet. Leave blank if you do not know the price.';
    const source = entry.estSource;
    if (!source) return 'Current price.';
    const staleNote = isSourceStale(source)
      ? ' Old price (' + core.STALE_DAYS + '+ days) — double-check at the store.'
      : '';
    if (source.type === 'store') {
      return (
        'From your price at ' +
        storeName(source.storeId) +
        (source.at ? ' · ' + core.relativeAge(source.at) : '') +
        staleNote
      );
    }
    if (source.type === 'high') {
      return (
        (source.count === 1
          ? 'Your last price for this item'
          : 'Highest of your last ' + (source.count || 3) + ' prices') +
        (source.at ? ' · ' + core.relativeAge(source.at) : '') +
        staleNote
      );
    }
    if (source.type === 'da' || source.type === 'common') {
      return 'Rough estimate from bundled sample prices, not live.';
    }
    if (source.type === 'typed') return 'You set this price.' + staleNote;
    if (source.type === 'today') return 'You adjusted this earlier.' + staleNote;
    return 'Current price.';
  }

  function openEditor(id) {
    const entry = findEntry(id);
    if (!entry) return;

    const checked = entry.checked;
    const originalPrice = core.entryPrice(entry);
    const baseUnit = entry.unit || unitForName(entry.name) || '';
    const hasBaseMode = isBaseUnit(baseUnit);
    const originalBasis = entryBasisFor(entry.unit, entry.priceUnit);
    let priceUnit =
      normalizePriceUnit(entry.priceUnit) ||
      (core.isWeightUnit(baseUnit)
        ? weightUnitLabel(baseUnit)
        : core.isPieceUnit(baseUnit) || !baseUnit
          ? 'pc'
          : null);
    let applyMode = 'today';
    let priceTouched = false;
    let liveSource = entry.estSource;
    let qty = Number(entry.qty) > 0 ? Number(entry.qty) : 1;
    let pricedPer =
      entry.pack && (entry.pack.pricedPer === 'piece' || entry.pack.pricedPer === 'pack')
        ? entry.pack.pricedPer
        : null;

    let savedWeight = core.isWeightUnit(priceUnit)
      ? { price: originalPrice, qty: qty, unit: priceUnit, source: entry.estSource }
      : null;
    let savedPiece = core.isPieceUnit(priceUnit)
      ? {
          price: originalPrice,
          qty: Math.max(1, Math.round(qty)),
          source: entry.estSource,
        }
      : null;
    let savedBase =
      hasBaseMode && priceUnit == null
        ? {
            price: originalPrice,
            qty: Math.max(1, Math.round(qty)),
            source: entry.estSource,
          }
        : null;

    function isWeightMode() {
      return core.isWeightUnit(priceUnit);
    }
    function isPieceMode(unit) {
      return core.isPieceUnit(priceUnit) || (!priceUnit && core.isPieceUnit(unit || currentUnit()));
    }
    function currentBasis(unit) {
      const u = unit || currentUnit();
      return entryBasisFor(u, priceUnit);
    }
    function weightBaseFor(unit) {
      return canonicalWeightUnit(unit || baseUnit);
    }
    function displayUnitFor() {
      return isWeightMode() ? priceUnit : null;
    }
    function toDisplayPrice(canonical, unit) {
      const displayUnit = displayUnitFor();
      return displayUnit
        ? core.convertPriceUnit(canonical, weightBaseFor(unit), displayUnit)
        : canonical;
    }
    function toDisplayQty(canonical, unit) {
      const displayUnit = displayUnitFor();
      return displayUnit
        ? core.convertQtyUnit(canonical, weightBaseFor(unit), displayUnit)
        : canonical;
    }
    function toCanonicalPrice(displayed, unit) {
      const displayUnit = displayUnitFor();
      return displayUnit
        ? core.convertPriceUnit(displayed, displayUnit, weightBaseFor(unit))
        : displayed;
    }
    function toCanonicalQty(displayed, unit) {
      const displayUnit = displayUnitFor();
      return displayUnit
        ? core.convertQtyUnit(displayed, displayUnit, weightBaseFor(unit))
        : displayed;
    }
    function inputPriceValue(value) {
      if (value == null) return '';
      const places = priceDecimalsFor(priceUnit || baseUnit);
      const factor = Math.pow(10, places);
      return String(Math.round(value * factor) / factor);
    }

    const nameInput = h('input', {
      class: 'text-input',
      type: 'text',
      value: entry.name,
      autocomplete: 'off',
      spellcheck: 'false',
      'data-autofocus': true,
    });

    const priceInput = h('input', {
      class: 'price-input',
      type: 'text',
      inputmode: 'decimal',
      value: inputPriceValue(toDisplayPrice(originalPrice, baseUnit)),
      'aria-label': 'Price',
      autocomplete: 'off',
    });

    const unitSelect = h(
      'select',
      { class: 'unit-chip-select', 'aria-label': 'Price unit' },
      h('option', { value: 'pc' }, 'each'),
      h('option', { value: 'kg' }, 'per kg'),
      h('option', { value: '100g' }, 'per 100g'),
      hasBaseMode
        ? h(
            'option',
            { value: 'pack' },
            'per ' + (String(baseUnit).toLowerCase() === 'pack' ? 'pack' : baseUnit)
          )
        : null
    );
    const unitChip = h('label', { class: 'unit-chip' }, unitSelect, icon('chevron'));
    const priceRow = h('div', { class: 'price-row' }, priceInput, unitChip);
    const priceLabel = h('span', { class: 'field-label' }, priceFieldLabel(checked));

    const estimateSummary = h('summary', { class: 'estimate-summary' });
    const estimateDetail = h('p', { class: 'estimate-detail' });
    const estimateNote = h(
      'details',
      { class: 'estimate-note' },
      estimateSummary,
      estimateDetail
    );

    function setEstimateNote(shortLabel, longText) {
      estimateSummary.textContent = '';
      estimateSummary.appendChild(document.createTextNode(shortLabel));
      estimateSummary.appendChild(icon('help'));
      estimateDetail.textContent = longText || '';
      estimateNote.hidden = !longText;
    }

    setEstimateNote(
      checked && entry.actual != null
        ? 'Actual'
        : entry.est == null
          ? 'No estimate'
          : 'Estimate',
      sourceText(entry)
    );

    const qtyInput = h('input', {
      class: 'qty-input',
      type: 'text',
      inputmode: isWeightMode() ? 'decimal' : 'numeric',
      value: formatQtyText(toDisplayQty(qty, baseUnit)),
      'aria-label': 'Quantity',
      autocomplete: 'off',
    });
    const qtyMinus = h(
      'button',
      { class: 'qty-step', type: 'button', 'aria-label': 'Decrease quantity' },
      icon('minus')
    );
    const qtyPlus = h(
      'button',
      { class: 'qty-step', type: 'button', 'aria-label': 'Increase quantity' },
      icon('plus')
    );
    const qtyLabel = h('span', { class: 'field-label' }, 'Quantity');
    const lineTotal = h('p', { class: 'line-total' });
    const qtyBlock = h(
      'div',
      { class: 'qty-block' },
      qtyLabel,
      h('div', { class: 'qty-row' }, qtyMinus, qtyInput, qtyPlus),
      lineTotal
    );

    function currentUnit() {
      return unitForName(nameInput.value) || baseUnit;
    }

    function setQty(value, unit) {
      const u = unit || currentUnit();
      const weightOn = isWeightMode();
      const canonical = weightOn
        ? toCanonicalQty(Number(value), u)
        : Math.round(Number(value));
      qty =
        Number.isFinite(canonical) && canonical > 0
          ? Math.min(maxQtyFor(u, priceUnit), canonical)
          : 1;
      qtyInput.value = formatQtyText(toDisplayQty(qty, u));
      refresh();
    }

    qtyMinus.addEventListener('click', function () {
      const u = currentUnit();
      setQty(toDisplayQty(qty, u) - 1, u);
    });
    qtyPlus.addEventListener('click', function () {
      const u = currentUnit();
      setQty(toDisplayQty(qty, u) + 1, u);
    });
    qtyInput.addEventListener('input', function () {
      const n = Number(qtyInput.value);
      if (Number.isFinite(n) && n > 0) {
        const u = currentUnit();
        const canonical = isWeightMode() ? toCanonicalQty(n, u) : Math.round(n);
        qty = Math.min(maxQtyFor(u, priceUnit), canonical);
        refresh();
      }
    });
    qtyInput.addEventListener('blur', function () { setQty(qtyInput.value, currentUnit()); });

    const segToday = h(
      'button',
      { class: 'seg-btn on', type: 'button', 'aria-pressed': 'true' },
      'Just today'
    );
    const segNormal = h(
      'button',
      { class: 'seg-btn', type: 'button', 'aria-pressed': 'false' },
      'Save as new normal'
    );
    const segWrap = h(
      'div',
      { class: 'apply' },
      h('span', { class: 'field-label' }, 'Price applies to'),
      h('div', { class: 'seg' }, segToday, segNormal)
    );

    function setMode(mode) {
      applyMode = mode;
      segToday.classList.toggle('on', mode === 'today');
      segNormal.classList.toggle('on', mode === 'normal');
      segToday.setAttribute('aria-pressed', mode === 'today' ? 'true' : 'false');
      segNormal.setAttribute('aria-pressed', mode === 'normal' ? 'true' : 'false');
    }

    segToday.addEventListener('click', function () { setMode('today'); });
    segNormal.addEventListener('click', function () { setMode('normal'); });

    const pppInput = h('input', {
      class: 'text-input',
      type: 'text',
      inputmode: 'decimal',
      value: entry.pack ? String(entry.pack.piecesPerPack) : '',
      placeholder: 'e.g. 22',
      'aria-label': 'Pieces per pack',
    });
    const ppmInput = h('input', {
      class: 'text-input',
      type: 'text',
      inputmode: 'decimal',
      value: entry.pack ? String(entry.pack.piecesPerMeal) : '',
      placeholder: 'e.g. 2',
      'aria-label': 'Pieces per meal',
    });
    const basisPiece = h(
      'button',
      { class: 'seg-btn', type: 'button', 'aria-pressed': 'false' },
      'One piece'
    );
    const basisPack = h(
      'button',
      { class: 'seg-btn', type: 'button', 'aria-pressed': 'false' },
      'One pack'
    );
    const basisWrap = h(
      'div',
      { class: 'pack-basis' },
      h('span', { class: 'field-label' }, 'Price is for'),
      h('div', { class: 'seg' }, basisPiece, basisPack)
    );
    basisPiece.addEventListener('click', function () {
      pricedPer = 'piece';
      refresh();
    });
    basisPack.addEventListener('click', function () {
      pricedPer = 'pack';
      refresh();
    });

    const packResult = h('p', { class: 'pack-result' });
    const packDetails = h(
      'details',
      { class: 'pack' },
      h('summary', {}, 'Meal cost (optional)'),
      basisWrap,
      h('div', { class: 'two' }, field('Pieces per pack', pppInput), field('Pieces per meal', ppmInput)),
      h(
        'p',
        { class: 'pack-hint' },
        'Choose whether the price is for one piece or one pack. Per-piece pricing works for eggs, pandesal, vegetables, or anything sold by piece: pack price = price × pieces per pack.'
      ),
      packResult
    );
    if (entry.pack) packDetails.open = true;

    function refresh() {
      const unit = currentUnit();
      const weightOn = isWeightMode();
      const pieceOn = isPieceMode(unit);
      const displayUnit = displayUnitFor();
      const decimals = priceDecimalsFor(displayUnit || priceUnit || unit);
      const displayPrice = core.parsePrice(priceInput.value, decimals);
      const canonicalPrice = weightOn
        ? toCanonicalPrice(displayPrice, unit)
        : displayPrice;
      const price = canonicalPrice == null ? null : core.round2(canonicalPrice);
      const displayQty = Number(qtyInput.value);
      const canonicalQty = weightOn
        ? toCanonicalQty(displayQty, unit)
        : Math.round(displayQty);
      const effectiveQty =
        Number.isFinite(canonicalQty) && canonicalQty > 0 ? canonicalQty : qty;
      const shownQty =
        Number.isFinite(displayQty) && displayQty > 0
          ? weightOn
            ? displayQty
            : Math.round(displayQty)
          : toDisplayQty(effectiveQty, unit);
      const effectiveBasis =
        pricedPer || (pieceOn ? 'piece' : 'pack');
      const differs =
        (price == null ? null : price) !== (originalPrice == null ? null : originalPrice) ||
        (price != null && currentBasis(unit) !== originalBasis);
      segWrap.hidden = checked || !differs;
      priceLabel.textContent = priceFieldLabel(checked);
      unitSelect.value = core.isPieceUnit(priceUnit)
        ? 'pc'
        : core.isWeightUnit(priceUnit)
          ? weightUnitLabel(priceUnit)
          : hasBaseMode
            ? 'pack'
            : 'pc';

      qtyLabel.textContent = weightOn
        ? 'Quantity (' + weightUnitLabel(displayUnit || unit) + ')'
        : 'Quantity';
      qtyInput.setAttribute(
        'aria-label',
        weightOn
          ? 'Quantity in ' + weightUnitLabel(displayUnit || unit)
          : 'Quantity'
      );
      qtyInput.setAttribute(
        'inputmode',
        weightOn ? 'decimal' : 'numeric'
      );

      basisPiece.classList.toggle('on', effectiveBasis === 'piece');
      basisPack.classList.toggle('on', effectiveBasis === 'pack');
      basisPiece.setAttribute(
        'aria-pressed',
        effectiveBasis === 'piece' ? 'true' : 'false'
      );
      basisPack.setAttribute(
        'aria-pressed',
        effectiveBasis === 'pack' ? 'true' : 'false'
      );

      lineTotal.textContent = '';
      if (price == null) {
        lineTotal.textContent = 'Add a price to see the line total.';
      } else {
        lineTotal.appendChild(
          document.createTextNode(
            formatQtyText(shownQty) +
              ' × ' +
              formatUnitMoney(displayPrice, displayUnit || priceUnit || unit) +
              ' = '
          )
        );
        lineTotal.appendChild(
          h('b', {}, core.formatPeso(core.round2(price * effectiveQty)))
        );
      }

      const meal = core.mealCostForEntry({
        unitPrice: price,
        unit: pieceOn ? 'pc' : unit,
        pricedPer: pricedPer,
        piecesPerPack: core.parsePrice(pppInput.value),
        piecesPerMeal: core.parsePrice(ppmInput.value),
      });
      packResult.textContent = '';
      if (meal) {
        packResult.appendChild(
          document.createTextNode(
            'Pack ' +
              core.formatPeso(meal.packPrice) +
              ' · ' +
              formatMeals(meal.meals) +
              ' meals per pack · '
          )
        );
        packResult.appendChild(h('strong', {}, core.formatPeso(meal.cost) + ' per meal'));
      } else if (price == null) {
        packResult.textContent = 'Add a price above to see cost per meal.';
      } else {
        packResult.textContent = 'Enter pieces per pack and pieces per meal.';
      }
    }

    function setTargetPrice(target, saved) {
      const unit = currentUnit();
      const basis = target === 'pc' ? 'pc' : target === 'weight' ? 'weight' : 'base';
      let price = saved ? saved.price : null;
      let source = saved ? saved.source || null : null;

      if (!checked && price == null) {
        const found = core.estimateFor({
          name: nameInput.value.trim(),
          storeId: currentStoreId(),
          history: state.history,
          catalogItems: CATALOG,
          unitBasis: basis,
        });
        price = found.price;
        source = found.source;
      }

      if (price == null) {
        priceInput.value = '';
        liveSource = null;
        const short = checked ? 'Actual' : 'No estimate';
        if (target === 'pc') {
          setEstimateNote(
            short,
            checked
              ? 'Enter the actual price each.'
              : 'No per-piece estimate yet. Enter the price each.'
          );
        } else if (target === 'weight') {
          const label = isHundredGramUnit(priceUnit)
            ? 'per 100g'
            : isGramUnit(priceUnit)
              ? 'per g'
              : 'per kg';
          setEstimateNote(
            short,
            checked
              ? 'Enter the actual price ' + label + '.'
              : 'No estimate ' + label + ' yet. Enter the price ' + label + '.'
          );
        } else {
          setEstimateNote(
            short,
            checked
              ? 'Enter the actual price per ' + baseUnit + '.'
              : 'Enter the price per ' + baseUnit + '.'
          );
        }
        return;
      }

      liveSource = source || { type: 'typed', at: Date.now() };
      priceInput.value =
        target === 'weight'
          ? inputPriceValue(toDisplayPrice(price, unit))
          : inputPriceValue(price);
      setEstimateNote(
        checked ? 'Actual' : 'Estimate',
        sourceText({
          checked: checked,
          actual: checked ? price : null,
          est: price,
          estSource: liveSource,
        })
      );
    }

    function setPriceUnit(next) {
      const unit = currentUnit();
      const wasWeight = isWeightMode();
      const wasPiece = core.isPieceUnit(priceUnit);
      const wasBase = hasBaseMode && priceUnit == null;
      const nextIsWeight = core.isWeightUnit(next);
      const nextIsPiece = core.isPieceUnit(next);
      const nextIsBase = next === 'base';

      if (
        (wasWeight && nextIsWeight && next === priceUnit) ||
        (wasPiece && nextIsPiece) ||
        (wasBase && nextIsBase)
      ) {
        return;
      }

      // Remember the basis we are leaving so it can be restored later.
      if (wasWeight) {
        const decimals = priceDecimalsFor(displayUnitFor() || unit);
        const canonicalPrice = toCanonicalPrice(
          core.parsePrice(priceInput.value, decimals),
          unit
        );
        const canonicalQty = toCanonicalQty(Number(qtyInput.value), unit);
        savedWeight = {
          price: canonicalPrice,
          qty:
            Number.isFinite(canonicalQty) && canonicalQty > 0
              ? Math.min(maxQtyFor(unit, priceUnit), canonicalQty)
              : qty,
          unit: priceUnit,
          source: liveSource,
        };
      } else if (wasPiece) {
        savedPiece = {
          price: core.parsePrice(priceInput.value),
          qty: Math.max(
            1,
            Math.min(999, Math.round(Number(qtyInput.value) || qty || 1))
          ),
          source: liveSource,
        };
      } else if (wasBase) {
        savedBase = {
          price: core.parsePrice(priceInput.value),
          qty: Math.max(
            1,
            Math.min(999, Math.round(Number(qtyInput.value) || qty || 1))
          ),
          source: liveSource,
        };
      }

      if (nextIsWeight && wasWeight) {
        // kg <-> g: convert both values, keeping the same price source.
        priceUnit = next;
        qty = savedWeight.qty;
        qtyInput.value = formatQtyText(toDisplayQty(qty, unit));
        priceInput.value = inputPriceValue(toDisplayPrice(savedWeight.price, unit));
      } else if (nextIsWeight) {
        priceUnit = next;
        qty = savedWeight && savedWeight.qty > 0 ? savedWeight.qty : 1;
        qtyInput.value = formatQtyText(toDisplayQty(qty, unit));
        setTargetPrice('weight', savedWeight);
      } else if (nextIsPiece) {
        priceUnit = 'pc';
        qty = savedPiece && savedPiece.qty > 0 ? savedPiece.qty : 1;
        qtyInput.value = String(qty);
        setTargetPrice('pc', savedPiece);
      } else if (nextIsBase) {
        priceUnit = null;
        qty =
          savedBase && savedBase.qty > 0
            ? savedBase.qty
            : Math.max(
                1,
                Math.min(999, Math.round(Number(qtyInput.value) || qty || 1))
              );
        qtyInput.value = String(qty);
        setTargetPrice('base', savedBase);
      }

      renderSteps();
      refresh();
    }

    unitSelect.addEventListener('change', function () {
      setPriceUnit(unitSelect.value === 'pack' ? 'base' : unitSelect.value);
    });

    const stepsWrap = h('div', { class: 'steps' });

    function renderSteps() {
      stepsWrap.textContent = '';
      const gram = isWeightMode() && isGramUnit(priceUnit);
      const amounts = gram ? [-0.05, -0.01, 0.01, 0.05] : [-5, -1, 1, 5];
      amounts.forEach(function (amount) {
        const button = h(
          'button',
          { class: 'step-btn', type: 'button', 'data-step': amount },
          (amount > 0 ? '+' : '−') + Math.abs(amount).toFixed(gram ? 2 : 0)
        );
        button.addEventListener('click', function () {
          const unit = currentUnit();
          const displayUnit = displayUnitFor(unit);
          const decimals = priceDecimalsFor(displayUnit || unit);
          const factor = Math.pow(10, decimals);
          const current = core.parsePrice(priceInput.value, decimals) || 0;
          const next = Math.max(0, Math.round((current + amount) * factor) / factor);
          priceTouched = true;
          priceInput.value = String(next);
          refresh();
        });
        stepsWrap.appendChild(button);
      });
    }

    priceInput.addEventListener('input', function () {
      priceTouched = true;
      refresh();
    });
    pppInput.addEventListener('input', refresh);
    ppmInput.addEventListener('input', refresh);
    nameInput.addEventListener('input', function () {
      const unit = currentUnit();
      if (!priceUnit && core.isWeightUnit(unit)) priceUnit = weightUnitLabel(unit);
      renderSteps();
      const autoReprice =
        !checked &&
        !priceTouched &&
        (!liveSource || (liveSource.type !== 'typed' && liveSource.type !== 'today'));
      if (autoReprice) {
        const found = core.estimateFor({
          name: nameInput.value.trim(),
          storeId: currentStoreId(),
          history: state.history,
          catalogItems: CATALOG,
          unitBasis: currentBasis(unit),
        });
        priceInput.value = inputPriceValue(
          toDisplayPrice(found.price, unit)
        );
        liveSource = found.source;
        setEstimateNote(
          found.price == null ? 'No estimate' : 'Estimate',
          sourceText({
            checked: false,
            est: found.price,
            estSource: found.source,
          })
        );
      }
      refresh();
    });

    const recentPoints = state.history
      .filter(function (p) {
        return core.keyOf(p.name || p.key) === core.keyOf(entry.name);
      })
      .slice(0, 3);

    const recent = recentPoints.length
      ? h(
          'div',
          { class: 'recent' },
          h('p', { class: 'recent-title' }, 'Your recent prices'),
          recentPoints.map(function (p) {
            const pointSuffix =
              p.unitBasis === 'pc'
                ? ' / pc'
                : p.unitBasis === 'weight' || core.isWeightUnit(baseUnit)
                  ? ' / ' + weightUnitLabel(baseUnit || 'kg')
                  : '';
            return h(
              'div',
              { class: 'recent-row' },
              h('span', {}, storeName(p.storeId) + ' · ' + core.relativeAge(p.at)),
              h(
                'b',
                {},
                core.formatPeso(p.price) + pointSuffix
              )
            );
          })
        )
      : null;

    const deleteButton = h(
      'button',
      { class: 'btn btn-danger', type: 'button' },
      'Delete'
    );
    deleteButton.addEventListener('click', function () { deleteEntry(entry.id); });

    const saveButton = h(
      'button',
      { class: 'btn btn-primary', type: 'submit' },
      checked ? 'Save actual price' : 'Save'
    );

    const form = h(
      'form',
      {},
      field('Item', nameInput),
      h(
        'div',
        { class: 'price-edit' },
        priceLabel,
        priceRow,
        stepsWrap,
        estimateNote
      ),
      qtyBlock,
      segWrap,
      packDetails,
      recent,
      h('div', { class: 'sheet-actions' }, deleteButton, saveButton)
    );

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      const name = core.plainName(nameInput.value);
      if (!name) {
        nameInput.classList.add('invalid');
        nameInput.focus();
        setTimeout(function () { nameInput.classList.remove('invalid'); }, 500);
        return;
      }

      const newKey = core.keyOf(name);
      const nameChanged = newKey !== entry.key;
      const finalUnit = unitForName(name) || baseUnit;
      const finalPriceUnit = normalizePriceUnit(priceUnit);
      const weightOn = core.isWeightUnit(finalPriceUnit);
      const decimals = priceDecimalsFor(finalPriceUnit || finalUnit);
      const canonicalPrice = weightOn
        ? toCanonicalPrice(
            core.parsePrice(priceInput.value, decimals),
            finalUnit
          )
        : core.parsePrice(priceInput.value, decimals);
      const price =
        canonicalPrice == null ? null : core.round2(canonicalPrice);
      const finalBasis = entryBasisFor(finalUnit, finalPriceUnit);
      const changed =
        (price == null ? null : price) !== (originalPrice == null ? null : originalPrice) ||
        finalBasis !== originalBasis;
      const canonicalQty = weightOn
        ? toCanonicalQty(Number(qtyInput.value), finalUnit)
        : Math.round(Number(qtyInput.value));
      qty =
        Number.isFinite(canonicalQty) && canonicalQty > 0
          ? Math.min(maxQtyFor(finalUnit, finalPriceUnit), canonicalQty)
          : qty;

      entry.name = name;
      entry.key = newKey;
      entry.qty = weightOn || (!finalPriceUnit && core.isWeightUnit(finalUnit))
        ? qty
        : Math.round(qty);
      entry.unit = finalUnit;
      entry.priceUnit = finalPriceUnit;

      if (entry.checked) {
        entry.actual = price;
      } else {
        entry.est = price;
        if (price == null) {
          entry.estSource = null;
        } else if (changed) {
          if (applyMode === 'normal') {
            addPricePoint(name, newKey, currentStoreId(), price, null, finalBasis);
            entry.estSource = { type: 'store', at: Date.now(), storeId: currentStoreId() };
          } else if (!priceTouched && liveSource && (nameChanged || finalBasis !== originalBasis)) {
            entry.estSource = liveSource;
          } else {
            entry.estSource = { type: 'today', at: Date.now() };
          }
        } else if (nameChanged) {
          entry.estSource = liveSource;
        }
      }

      const piecesPerPack = core.parsePrice(pppInput.value);
      const piecesPerMeal = core.parsePrice(ppmInput.value);
      entry.pack =
        piecesPerPack != null && piecesPerPack > 0 && piecesPerMeal != null && piecesPerMeal > 0
          ? {
              piecesPerPack: piecesPerPack,
              piecesPerMeal: piecesPerMeal,
              pricedPer: pricedPer,
            }
          : null;
      rememberPack(newKey, entry.pack);
      rememberUnitToken(newKey, currentStoreId(), entry.priceUnit, entry.unit);

      save();
      closeSheet();
      render();
    });

    renderSteps();
    refresh();
    openSheet(h('div', {}, sheetHead(checked ? 'Actual price' : 'Edit item'), form));
  }

  /* ------------------------------------------------------------------ *
   * Row menu
   * ------------------------------------------------------------------ */

  function openRowMenu(id) {
    const entry = findEntry(id);
    if (!entry) return;
    const index = state.list.entries.indexOf(entry);

    const content = h(
      'div',
      {},
      sheetHead(entry.name),
      h(
        'div',
        { class: 'menu-list' },
        menuButton('Edit item', 'price, quantity and details', function () { openEditor(id); }, false, '', 'tag'),
        menuButton(
          entry.checked ? 'Mark not bought' : 'Mark bought',
          '',
          function () { toggleChecked(id); closeSheet(); },
          false,
          '',
          'check'
        ),
        menuButton('Move up', '', function () { moveEntry(id, -1); }, index === 0, '', 'back'),
        menuButton(
          'Move down',
          '',
          function () { moveEntry(id, 1); },
          index === state.list.entries.length - 1,
          '',
          'chevron'
        ),
        menuButton(
          'Delete item',
          '',
          function () { deleteEntry(id); },
          false,
          'danger',
          'trash'
        )
      )
    );
    openSheet(content);
  }

  /* ------------------------------------------------------------------ *
   * Store picker
   * ------------------------------------------------------------------ */

  function openStoreEditSheet(store) {
    const input = h('input', {
      class: 'text-input',
      type: 'text',
      value: store.name,
      'aria-label': 'Store name',
      autocomplete: 'off',
      'data-autofocus': true,
    });
    const canDelete = state.stores.length > 1;
    const deleteBtn = h(
      'button',
      {
        class: 'btn btn-danger',
        type: 'button',
        disabled: !canDelete,
      },
      'Delete'
    );
    deleteBtn.addEventListener('click', function () {
      if (state.stores.length <= 1) return;
      confirmSheet({
        title: 'Delete "' + store.name + '"?',
        message: 'Past trips and saved prices stay in history, labeled as a removed store.',
        confirmLabel: 'Delete store',
        danger: true,
        onConfirm: function () {
          state.stores = state.stores.filter(function (s) { return s.id !== store.id; });
          if (state.units) delete state.units[store.id];
          const fallbackId = state.stores[0].id;
          if (state.list.storeId === store.id) state.list.storeId = fallbackId;
          if (state.settings.storeId === store.id) state.settings.storeId = fallbackId;
          save();
          closeSheet();
          render();
          toast('Removed ' + store.name);
        },
      });
    });

    const form = h(
      'form',
      {},
      field('Store name', input),
      h(
        'div',
        { class: 'sheet-actions' },
        deleteBtn,
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Save name')
      )
    );
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      const name = input.value.trim().replace(/\s+/g, ' ');
      if (!name) {
        input.focus();
        return;
      }
      const duplicate = state.stores.some(function (s) {
        return s.id !== store.id && core.keyOf(s.name) === core.keyOf(name);
      });
      if (duplicate) {
        toast('That store is already on your list');
        input.select();
        return;
      }
      store.name = name;
      save();
      closeSheet();
      render();
      toast('Renamed to ' + name);
    });

    openSheet(
      h(
        'div',
        {},
        sheetHead('Edit store', canDelete ? '' : 'Keep at least one store on the list.'),
        form
      )
    );
  }

  function openStoreSheet() {
    const options = state.stores.map(function (store) {
      const selected = store.id === currentStoreId();
      const selectBtn = h(
        'button',
        { class: 'store-option' + (selected ? ' on' : ''), type: 'button' },
        h('span', { class: 'dot' }, icon('check')),
        h('span', { class: 'grow' }, store.name)
      );
      selectBtn.addEventListener('click', function () {
        state.list.storeId = store.id;
        state.settings.storeId = store.id;
        save();
        closeSheet();
        render();
        toast('Shopping at ' + store.name);
      });
      const editBtn = h(
        'button',
        {
          class: 'store-edit-btn',
          type: 'button',
          'aria-label': 'Edit or delete ' + store.name,
        },
        icon('menu')
      );
      editBtn.addEventListener('click', function () { openStoreEditSheet(store); });
      return h('div', { class: 'store-row' }, selectBtn, editBtn);
    });

    const input = h('input', {
      class: 'text-input',
      type: 'text',
      placeholder: 'Add a store…',
      'aria-label': 'New store name',
      autocomplete: 'off',
    });
    const form = h(
      'form',
      { class: 'add-store' },
      input,
      h('button', { class: 'btn btn-primary', type: 'submit' }, 'Add')
    );

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      const name = input.value.trim().replace(/\s+/g, ' ');
      if (!name) {
        input.focus();
        return;
      }
      const duplicate = state.stores.some(function (s) {
        return core.keyOf(s.name) === core.keyOf(name);
      });
      if (duplicate) {
        toast('That store is already on your list');
        input.select();
        return;
      }
      const store = { id: uid('s'), name: name };
      state.stores.push(store);
      state.list.storeId = store.id;
      state.settings.storeId = store.id;
      save();
      closeSheet();
      render();
      toast('Added ' + name);
    });

    openSheet(
      h(
        'div',
        {},
        sheetHead('Store', 'Prices already on the list stay as they are.'),
        h('div', { class: 'store-list' }, options),
        form
      )
    );
  }

  /* ------------------------------------------------------------------ *
   * Weekly budget
   * ------------------------------------------------------------------ */

  function openBudgetSheet() {
    const current = Number(state.settings.weekBudget) || 0;
    const input = h('input', {
      class: 'text-input',
      type: 'text',
      inputmode: 'decimal',
      value: current ? String(current) : '',
      placeholder: 'e.g. 1500',
      'aria-label': 'Weekly budget',
      'data-autofocus': true,
    });

    const presets = [1000, 1500, 2000, 3000].map(function (amount) {
      const button = h('button', { class: 'preset', type: 'button' }, core.formatPeso(amount));
      button.addEventListener('click', function () { input.value = String(amount); });
      return button;
    });

    const weekStart = core.startOfWeek(Date.now(), 1);
    const snackTotal = core.snackWeekTotal({
      trips: state.trips,
      entries: state.list.entries,
      weekStart: weekStart,
    });

    const form = h(
      'form',
      {},
      field('Weekly budget', input),
      h('div', { class: 'presets' }, presets),
      h(
        'p',
        { class: 'snack-total' },
        'Snacks this week: ' + core.formatPeso(snackTotal)
      ),
      h(
        'div',
        { class: 'sheet-actions' },
        h(
          'button',
          {
            class: 'btn btn-ghost',
            type: 'button',
            onclick: function () {
              state.settings.weekBudget = 0;
              save();
              closeSheet();
              render();
              toast('Weekly budget removed');
            },
          },
          'Remove'
        ),
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Save budget')
      )
    );

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      const value = core.parsePrice(input.value);
      state.settings.weekBudget = value == null ? 0 : value;
      save();
      closeSheet();
      render();
      toast(value == null ? 'Weekly budget removed' : 'Weekly budget ' + core.formatPeso(value));
    });

    openSheet(
      h(
        'div',
        {},
        sheetHead('Weekly budget', 'The bar includes this list’s estimates.'),
        form
      )
    );
  }

  /* ------------------------------------------------------------------ *
   * Finish shopping
   * ------------------------------------------------------------------ */

  function openFinishSheet() {
    const entries = state.list.entries;
    if (!entries.length) {
      openSheet(
        h(
          'div',
          {},
          sheetHead('Done shopping'),
          h('p', { class: 'sheet-sub' }, 'Your list is empty. Add an item first.'),
          h(
            'button',
            { class: 'btn btn-ghost', type: 'button', style: 'width:100%', onclick: closeSheet },
            'Close'
          )
        )
      );
      return;
    }

    const totals = core.totals(entries);
    const bought = totals.checkedCount;
    const left = entries.length - bought;
    const boughtEntries = entries.filter(function (e) { return e.checked; });
    const units = boughtEntries.reduce(function (sum, e) {
      return sum + (Number(e.qty) > 0 ? Number(e.qty) : 1);
    }, 0);

    // Carry-over is opt-in when no items are marked bought, so “Start a new
    // list” really starts fresh. When a trip is saved, keeping unbought items
    // for the next list stays the default.
    const keepInput = h('input', { type: 'checkbox', checked: bought > 0 && left > 0 });
    const keepRow = h(
      'label',
      { class: 'keep-row' },
      keepInput,
      h(
        'span',
        {},
        'Keep ' + left + ' unpurchased item' + (left === 1 ? '' : 's') + ' for the next list'
      )
    );
    keepRow.hidden = left === 0;

    const summary = h(
      'div',
      { class: 'finish-summary' },
      h(
        'div',
        { class: 'finish-row' },
        h('span', {}, 'Bought'),
        h(
          'b',
          {},
          bought +
            ' item' +
            (bought === 1 ? '' : 's') +
            (Number.isInteger(units) && units !== bought
              ? ' · ' + units + ' unit' + (units === 1 ? '' : 's')
              : '')
        )
      ),
      h('div', { class: 'finish-row' }, h('span', {}, 'Actual total'), h('b', {}, core.formatPeso(totals.actual))),
      left > 0
        ? h('div', { class: 'finish-row' }, h('span', {}, 'Not bought'), h('b', {}, left + ' item' + (left === 1 ? '' : 's')))
        : null
    );

    const form = h(
      'form',
      {},
      summary,
      keepRow,
      h(
        'p',
        { class: 'sheet-sub', style: 'margin:14px 0 12px' },
        bought > 0
          ? 'Saves the actual price of each bought item for next time, then starts a fresh list.'
          : 'No items are marked bought. This just starts a fresh list.'
      ),
      h(
        'div',
        { class: 'sheet-actions' },
        h('button', { class: 'btn btn-ghost', type: 'button', onclick: closeSheet }, 'Keep shopping'),
        h(
          'button',
          { class: 'btn btn-primary', type: 'submit' },
          bought > 0 ? 'Save trip & start new list' : 'Start a new list'
        )
      )
    );

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      const now = Date.now();
      let actualTotal = 0;

      entries.forEach(function (entry) {
        if (entry.pack) rememberPack(entry.key, entry.pack);
      });

      boughtEntries.forEach(function (entry) {
        const unit = core.entryPrice(entry);
        const line = core.entryLinePrice(entry);
        if (unit != null && line != null) {
          actualTotal += line;
          // History stores the unit price, never the line total.
          addPricePoint(
            entry.name,
            entry.key,
            currentStoreId(),
            unit,
            now,
            entryUnitBasis(entry)
          );
        }
      });
      actualTotal = core.round2(actualTotal);

      if (boughtEntries.length) {
        state.trips.unshift({
          id: state.list.id,
          storeId: currentStoreId(),
          startedAt: state.list.createdAt,
          endedAt: now,
          actualTotal: actualTotal,
          budget: Number(state.settings.weekBudget) || 0,
          boughtCount: boughtEntries.length,
          totalCount: entries.length,
          items: boughtEntries.map(function (entry) {
            const unit = core.entryPrice(entry);
            const amount = core.entryLinePrice(entry);
            return {
              name: entry.name,
              price: unit,
              qty: entry.qty || 1,
              lineTotal: amount,
              unit: entry.unit || null,
              priceUnit: entry.priceUnit || null,
            };
          }),
        });
        state.trips = state.trips.slice(0, MAX_TRIPS);
      }

      const carried = keepInput.checked
        ? entries
            .filter(function (e) { return !e.checked; })
            .map(function (entry) {
              return normalizeEntry(
                Object.assign({}, entry, { checked: false, actual: null })
              );
            })
        : [];

      const storeId = currentStoreId();
      state.list = newList(storeId, now);
      state.list.entries = carried;
      state.settings.storeId = storeId;
      save();
      closeSheet();
      render();
      toast(
        boughtEntries.length
          ? 'Trip saved · ' + core.formatPeso(actualTotal)
          : 'New list ready'
      );
    });

    openSheet(h('div', {}, sheetHead('Done shopping'), form));
  }

  /* ------------------------------------------------------------------ *
   * History screen
   * ------------------------------------------------------------------ */

  function formatDate(ts) {
    return new Date(ts).toLocaleDateString('en-PH', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  function formatTime(ts) {
    return new Date(ts).toLocaleTimeString('en-PH', {
      hour: 'numeric',
      minute: '2-digit',
    });
  }

  function historyEmpty(iconName, title, sub) {
    return h(
      'div',
      { class: 'history-empty' },
      icon(iconName),
      h('p', {}, title),
      h('p', { class: 'history-empty-sub' }, sub)
    );
  }

  function sparkline(values) {
    const span = h('span', { class: 'spark' });
    const w = 64;
    const height = 28;
    const pad = 4;
    const min = Math.min.apply(null, values);
    const max = Math.max.apply(null, values);
    const range = max - min;
    let points;
    if (values.length === 1) {
      points = [
        [pad, height / 2],
        [w - pad, height / 2],
      ];
    } else {
      points = values.map(function (value, index) {
        const x = pad + (index * (w - pad * 2)) / (values.length - 1);
        const y = range === 0 ? height / 2 : pad + (1 - (value - min) / range) * (height - pad * 2);
        return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
      });
    }
    const last = points[points.length - 1];
    span.innerHTML =
      '<svg viewBox="0 0 64 28" fill="none" aria-hidden="true" focusable="false">' +
      '<polyline points="' +
      points.map(function (p) { return p[0] + ',' + p[1]; }).join(' ') +
      '" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="' + last[0] + '" cy="' + last[1] + '" r="2.4" fill="currentColor"/>' +
      '</svg>';
    return span;
  }

  function openHistory() {
    hideSuggestions();
    if (ui.sheetOpen) closeSheet({ keepModalState: true, skipRestoreFocus: true });
    pushModalState();
    ui.historyTab = 'trips';
    ui.historyLastFocus = document.getElementById('menuBtn');
    el.historyView.hidden = false;
    document.body.style.overflow = 'hidden';
    syncBackgroundHidden();
    renderHistory();
    el.historyBack.focus({ preventScroll: true });
  }

  function closeHistory(options) {
    if (el.historyView.hidden) return;
    const opts = options || {};
    el.historyView.hidden = true;
    if (!ui.sheetOpen) {
      document.body.style.overflow = '';
      if (!opts.fromPop) popModalState();
    }
    syncBackgroundHidden();
    const back = ui.historyLastFocus;
    ui.historyLastFocus = null;
    if (back && document.contains(back)) back.focus({ preventScroll: true });
  }

  function renderHistory() {
    const tab = ui.historyTab === 'prices' ? 'prices' : 'trips';
    ui.historyTab = tab;
    el.tripsTab.classList.toggle('on', tab === 'trips');
    el.pricesTab.classList.toggle('on', tab === 'prices');
    el.tripsTab.setAttribute('aria-selected', tab === 'trips' ? 'true' : 'false');
    el.pricesTab.setAttribute('aria-selected', tab === 'prices' ? 'true' : 'false');
    el.historyBody.textContent = '';
    if (tab === 'trips') renderTripHistory();
    else renderPriceTrends();
  }

  function renderTripHistory() {
    const trips = state.trips.slice().sort(function (a, b) {
      return (b.endedAt || 0) - (a.endedAt || 0);
    });
    if (!trips.length) {
      el.historyBody.appendChild(
        historyEmpty(
          'clock',
          'No finished trips yet',
          'Tap Done shopping after a trip and the receipt will appear here.'
        )
      );
      return;
    }

    const allSpent = trips.reduce(function (sum, trip) {
      return sum + (Number(trip.actualTotal) || 0);
    }, 0);
    el.historyBody.appendChild(
      h(
        'p',
        { class: 'history-summary' },
        trips.length +
          ' trip' +
          (trips.length === 1 ? '' : 's') +
          ' · ' +
          core.formatPeso(core.round2(allSpent)) +
          ' spent'
      )
    );

    const list = h('div', { class: 'trip-list' });
    trips.forEach(function (trip) {
      const items = Array.isArray(trip.items) ? trip.items : [];
      const units = items.reduce(function (sum, item) {
        return sum + (Number(item.qty) > 0 ? Number(item.qty) : 1);
      }, 0);
      const total = Number(trip.actualTotal) || 0;
      const budget = numOrNull(trip.budget);
      const diff = budget != null && budget > 0 ? core.round2(budget - total) : null;

      let budgetLine;
      if (diff == null) {
        budgetLine = h(
          'div',
          { class: 'trip-budget' },
          h('span', {}, 'Budget'),
          h('span', {}, budget == null ? 'not recorded' : 'no budget set')
        );
      } else {
        const label = diff > 0 ? 'under' : diff < 0 ? 'over' : 'on budget';
        budgetLine = h(
          'div',
          { class: 'trip-budget' },
          h('span', {}, 'Budget ' + core.formatPeso(budget)),
          h(
            'span',
            { class: diff > 0 ? 'under' : diff < 0 ? 'over' : '' },
            diff === 0 ? 'On budget' : core.formatPeso(Math.abs(diff)) + ' ' + label
          )
        );
      }

      const receiptRows = items.map(function (item) {
        const qty = Number(item.qty) > 0 ? Number(item.qty) : 1;
        const unit = numOrNull(item.price);
        const baseUnit = item.unit ? String(item.unit) : null;
        const priceUnit = normalizePriceUnit(item.priceUnit);
        const weightDisplay = core.isWeightUnit(priceUnit)
          ? priceUnit
          : !priceUnit && core.isWeightUnit(baseUnit)
            ? baseUnit
            : null;
        const weightBase = weightDisplay ? canonicalWeightUnit(baseUnit) : null;
        const shownQty = weightDisplay
          ? core.convertQtyUnit(qty, weightBase, weightDisplay)
          : qty;
        const shownUnit = weightDisplay
          ? core.convertPriceUnit(unit, weightBase, weightDisplay)
          : unit;
        const line =
          numOrNull(item.lineTotal) != null
            ? Number(item.lineTotal)
            : unit != null
              ? core.round2(unit * qty)
              : null;
        return h(
          'div',
          { class: 'receipt-row' },
          h('span', { class: 'receipt-name' }, String(item.name || 'Item')),
          h(
            'span',
            { class: 'receipt-total' },
            line == null ? '—' : core.formatPeso(line)
          ),
          h(
            'span',
            { class: 'receipt-sub' },
            unit == null
              ? 'unpriced'
              : formatQtyText(shownQty) +
                  ' × ' +
                  formatUnitMoney(shownUnit, weightDisplay || priceUnit || baseUnit) +
                  ' ' +
                  unitEachLabel(baseUnit, null, priceUnit)
          )
        );
      });

      const copyBtn = h(
        'button',
        { class: 'receipt-copy-btn', type: 'button' },
        icon('plus'),
        'Copy items to current list'
      );
      copyBtn.addEventListener('click', function () {
        const existingKeys = new Set(
          state.list.entries.map(function (e) {
            return e.key + '|' + (entryBasisFor(e.unit, e.priceUnit) || '');
          })
        );
        let added = 0;
        items.forEach(function (item) {
          const name = String(item.name || '').trim();
          const key = core.keyOf(name);
          const tripUnit = item.unit ? String(item.unit) : unitForName(name);
          const tripPriceUnit = normalizePriceUnit(item.priceUnit);
          const tripBasis = entryBasisFor(tripUnit, tripPriceUnit);
          const dedupeKey = key + '|' + (tripBasis || '');
          if (!key || existingKeys.has(dedupeKey)) return;
          existingKeys.add(dedupeKey);
          const found = core.estimateFor({
            name: name,
            storeId: currentStoreId(),
            history: state.history,
            catalogItems: CATALOG,
            unitBasis: tripBasis,
          });
          const rememberedPack =
            state.packs && state.packs[key] ? normalizePack(state.packs[key]) : null;
          const tripQty = Number(item.qty) > 0 ? Number(item.qty) : 1;
          const isWeightMode =
            core.isWeightUnit(tripPriceUnit) || (!tripPriceUnit && core.isWeightUnit(tripUnit));
          state.list.entries.push({
            id: uid('e'),
            name: name,
            key: key,
            qty: isWeightMode
              ? Math.min(maxQtyFor(tripUnit, tripPriceUnit), tripQty)
              : Math.min(999, Math.round(tripQty)),
            unit: tripUnit,
            priceUnit: tripPriceUnit,
            est: found.price,
            estSource: found.source,
            actual: null,
            checked: false,
            pack: rememberedPack,
          });
          added += 1;
        });
        if (added > 0) {
          save();
          closeHistory();
          render();
          toast('Added ' + added + ' item' + (added === 1 ? '' : 's') + ' from trip');
        } else {
          toast('All items from this trip are already on your list');
        }
      });

      const receipt = items.length
        ? h(
            'details',
            { class: 'trip-receipt' },
            h(
              'summary',
              {},
              icon('receipt'),
              'View receipt (' + items.length + ' item' + (items.length === 1 ? '' : 's') + ')'
            ),
            receiptRows,
            copyBtn
          )
        : null;

      list.appendChild(
        h(
          'article',
          { class: 'trip-card' },
          h(
            'div',
            { class: 'trip-head' },
            h(
              'div',
              {},
              h(
                'div',
                { class: 'trip-date' },
                formatDate(trip.endedAt) + ' · ' + formatTime(trip.endedAt)
              ),
              h(
                'div',
                { class: 'trip-store' },
                icon('store'),
                storeName(trip.storeId)
              )
            ),
            h(
              'div',
              {},
              h('div', { class: 'trip-total' }, core.formatPeso(total)),
              h(
                'div',
                { class: 'trip-count' },
                items.length +
                  ' item' +
                  (items.length === 1 ? '' : 's') +
                  (Number.isInteger(units) && units !== items.length
                    ? ' · ' + units + ' unit' + (units === 1 ? '' : 's')
                    : '')
              )
            )
          ),
          budgetLine,
          receipt
        )
      );
    });
    el.historyBody.appendChild(list);
  }

  function renderPriceTrends() {
    const groups = new Map();
    const basesByKey = new Map();
    state.history.forEach(function (point) {
      const key = core.keyOf(point.name || point.key);
      if (!key) return;
      const defaultUnit = unitForName(point.name);
      const basis =
        point.unitBasis === 'weight' || point.unitBasis === 'pc'
          ? point.unitBasis
          : core.unitBasisFor(defaultUnit);
      let set = basesByKey.get(key);
      if (!set) {
        set = new Set();
        basesByKey.set(key, set);
      }
      if (basis) set.add(basis);
    });

    state.history.forEach(function (point) {
      const key = core.keyOf(point.name || point.key);
      if (!key) return;
      const defaultUnit = unitForName(point.name);
      const basis =
        point.unitBasis === 'weight' || point.unitBasis === 'pc'
          ? point.unitBasis
          : core.unitBasisFor(defaultUnit);
      const groupKey = key + '|' + (basis || '');
      let list = groups.get(groupKey);
      if (!list) {
        list = { key: key, basis: basis, points: [] };
        groups.set(groupKey, list);
      }
      list.points.push(point);
    });

    const items = Array.from(groups.values())
      .map(function (group) {
        group.points.sort(function (a, b) { return b.at - a.at; });
        const bases = basesByKey.get(group.key);
        const mixed = bases && bases.size > 1;
        const baseName = group.points[0].name;
        const defaultBasis = core.unitBasisFor(unitForName(baseName));
        const unitTag =
          group.basis === 'pc' && (mixed || defaultBasis !== 'pc')
            ? ' · per pc'
            : group.basis === 'weight' && (mixed || defaultBasis !== 'weight')
              ? ' · per kg'
              : '';
        return { name: baseName + unitTag, rawName: baseName, basis: group.basis, points: group.points };
      })
      .sort(function (a, b) { return b.points[0].at - a.points[0].at; });

    if (!items.length) {
      el.historyBody.appendChild(
        historyEmpty(
          'receipt',
          'No price history yet',
          'Finish a trip or choose “Save as new normal” to start remembering prices.'
        )
      );
      return;
    }

    el.historyBody.appendChild(
      h(
        'p',
        { class: 'history-summary' },
        items.length + ' item' + (items.length === 1 ? '' : 's') + ' with saved prices'
      )
    );

    const list = h('div', { class: 'price-list' });
    items.forEach(function (item) {
      const latest = item.points[0];
      const previous = item.points[1];
      const diff = previous ? core.round2(latest.price - previous.price) : null;
      const deltaClass = diff == null || diff === 0 ? 'flat' : diff > 0 ? 'up' : 'down';
      const deltaText =
        diff == null
          ? 'first price'
          : diff === 0
            ? 'no change'
            : (diff > 0 ? '+' : '−') + core.formatPeso(Math.abs(diff));

      const chart = sparkline(
        item.points
          .slice(0, 8)
          .reverse()
          .map(function (point) { return point.price; })
      );

      const shown = item.points.slice(0, 12);
      const points = h(
        'div',
        { class: 'price-points' },
        shown.map(function (point) {
          const delBtn = h(
            'button',
            {
              class: 'point-del',
              type: 'button',
              'aria-label':
                'Delete ' +
                core.formatPeso(point.price) +
                ' price for ' +
                item.name +
                ' from ' +
                formatDate(point.at),
            },
            icon('close')
          );
          delBtn.addEventListener('click', function () {
            const idx = state.history.indexOf(point);
            if (idx < 0) return;
            const removed = state.history.splice(idx, 1)[0];
            save();
            renderHistory();
            toast('Removed price for ' + item.name, 'Undo', function () {
              state.history = core.addHistory(state.history, removed, MAX_HISTORY);
              save();
              if (!el.historyView.hidden) renderHistory();
            });
          });
          return h(
            'div',
            { class: 'price-point' },
            h(
              'span',
              { class: 'price-point-meta' },
              storeName(point.storeId) + ' · ' + formatDate(point.at)
            ),
            h('span', { class: 'price-point-right' }, h('b', {}, core.formatPeso(point.price)), delBtn)
          );
        }),
        item.points.length > shown.length
          ? h(
              'div',
              { class: 'price-point' },
              h('span', {}, 'Earlier prices hidden'),
              h('b', {}, '…')
            )
          : null
      );

      list.appendChild(
        h(
          'details',
          { class: 'price-card' },
          h(
            'summary',
            {},
            h('span', { class: 'check' }, itemIcon(item.name)),
            h(
              'span',
              { class: 'price-main' },
              h('span', { class: 'price-name' }, item.name),
              h(
                'span',
                { class: 'price-sub' },
                item.points.length +
                  ' price' +
                  (item.points.length === 1 ? '' : 's') +
                  ' · ' +
                  core.relativeAge(latest.at)
              )
            ),
            chart,
            h(
              'span',
              { class: 'price-latest' },
              core.formatPeso(latest.price),
              h('span', { class: 'price-delta ' + deltaClass }, deltaText)
            )
          ),
          points
        )
      );
    });
    el.historyBody.appendChild(list);
  }

  /* ------------------------------------------------------------------ *
   * Backup and appearance
   * ------------------------------------------------------------------ */

  async function exportBackup() {
    const payload = core.buildBackup(state);
    const json = JSON.stringify(payload, null, 2);
    const now = new Date();
    const pad = function (n) { return String(n).padStart(2, '0'); };
    const filename =
      'grocery-backup-' +
      now.getFullYear() +
      '-' +
      pad(now.getMonth() + 1) +
      '-' +
      pad(now.getDate()) +
      '.json';

    if (typeof File === 'function' && navigator.share && navigator.canShare) {
      try {
        const file = new File([json], filename, { type: 'application/json' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: 'Grocery List backup',
            files: [file],
          });
          toast('Backup shared');
          return;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }

    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toast('Backup downloaded');
  }

  function openBackupSheet() {
    const fileInput = h('input', {
      type: 'file',
      accept: 'application/json,.json',
      style: 'display:none',
      'aria-label': 'Choose a backup file',
    });

    fileInput.addEventListener('change', function () {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      file
        .text()
        .then(function (text) {
          const backup = core.parseBackup(text);
          const preview = sanitize(backup.data);
          confirmSheet({
            title: 'Replace with this backup?',
            message:
              'This backup has ' +
              preview.list.entries.length +
              ' list item(s), ' +
              preview.history.length +
              ' price points, and ' +
              preview.trips.length +
              ' trip(s). It will replace everything currently in the app.',
            confirmLabel: 'Replace data',
            danger: true,
            onConfirm: function () {
              state = preview;
              save();
              applyTheme();
              closeSheet();
              render();
              toast('Backup restored');
            },
          });
        })
        .catch(function () {
          toast('That file is not a grocery backup');
        })
        .finally(function () {
          fileInput.value = '';
        });
    });

    const exportButton = h(
      'button',
      { class: 'btn btn-primary', type: 'button' },
      icon('download'),
      'Export backup'
    );
    exportButton.addEventListener('click', exportBackup);

    const importButton = h(
      'button',
      { class: 'btn btn-ghost', type: 'button' },
      icon('backup'),
      'Import backup'
    );
    importButton.addEventListener('click', function () { fileInput.click(); });

    openSheet(
      h(
        'div',
        {},
        sheetHead('Backup', 'A plain JSON file. Keep it somewhere safe.'),
        h('div', { class: 'stack' }, exportButton, importButton, fileInput),
        h(
          'p',
          { class: 'backup-note' },
          'Everything stays on this phone unless you export it. Importing replaces the current list, price history, trips, stores, and settings.'
        )
      )
    );
  }

  function openAppearanceSheet() {
    const current = state.settings.theme === 'dark' ? 'dark' : 'light';
    const options = [
      {
        id: 'light',
        label: 'Light',
        sub: 'High contrast for bright stores',
        icon: 'sun',
      },
      {
        id: 'dark',
        label: 'Dark',
        sub: 'Lower glare at night',
        icon: 'moon',
      },
    ];

    const list = h('div', {});
    options.forEach(function (option) {
      const selected = current === option.id;
      const button = h(
        'button',
        { class: 'store-option' + (selected ? ' on' : ''), type: 'button' },
        h('span', { class: 'dot' }, icon('check')),
        icon(option.icon),
        h(
          'span',
          { class: 'grow' },
          h('span', { class: 'menu-label' }, option.label),
          h('span', { class: 'store-sub' }, option.sub)
        )
      );
      button.addEventListener('click', function () {
        state.settings.theme = option.id;
        save();
        applyTheme();
        closeSheet();
        render();
        toast(option.label + ' mode');
      });
      list.appendChild(button);
    });

    openSheet(
      h(
        'div',
        {},
        sheetHead('Appearance', 'Light is the default. Dark is optional.'),
        list
      )
    );
  }

  /* ------------------------------------------------------------------ *
   * Menu, help, confirm
   * ------------------------------------------------------------------ */

  function openMenu() {
    const items = [
      menuButton('Trip history', 'receipts and price trends', openHistory, false, '', 'clock'),
      menuButton('Export / import backup', 'plain JSON file', openBackupSheet, false, '', 'backup'),
      menuButton('How estimates work', 'sources, offline, install', openHelpSheet, false, '', 'help'),
      menuButton(
        'Appearance',
        state.settings.theme === 'dark' ? 'dark' : 'light',
        openAppearanceSheet,
        false,
        '',
        state.settings.theme === 'dark' ? 'moon' : 'sun'
      ),
    ];

    if (ui.deferredPrompt) {
      items.push(
        menuButton('Install on phone', 'add to home screen', installApp, false, '', 'download')
      );
    }

    items.push(
      menuButton(
        'Clear list',
        'remove all items',
        function () {
          confirmSheet({
            title: 'Clear the list?',
            message:
              'This removes every item from the current list. Your saved prices and past trips stay.',
            confirmLabel: 'Clear list',
            danger: true,
            onConfirm: function () {
              state.list.entries = [];
              save();
              closeSheet();
              render();
              toast('List cleared');
            },
          });
        },
        state.list.entries.length === 0,
        'danger',
        'trash'
      )
    );

    openSheet(h('div', {}, sheetHead('Options'), h('div', { class: 'menu-list' }, items)));
  }

  function openHelpSheet() {
    const note =
      (DA.note || 'DA prices are bundled sample ranges, not live data.') +
      ' ' +
      (COMMON.note || 'Common-item prices are bundled starter estimates, not live.');
    const help = h(
      'div',
      { class: 'help' },
      h('h3', {}, 'Estimates lean high'),
      h(
        'p',
        {},
        'The app would rather overestimate than leave you short at the counter. When you check an item off, the real price replaces the estimate, so the total only gets better.'
      ),
      h('h3', {}, 'Where prices come from'),
      h(
        'ul',
        {},
        h('li', {}, 'Your own price for that item at this store (freshest).'),
        h('li', {}, 'The highest of your last 3 prices for that item.'),
        h('li', {}, 'A rough bundled estimate for raw goods or packaged staples.'),
        h('li', {}, 'Blank, with “unpriced” shown in the total.')
      ),
      h(
        'p',
        {},
        'Every price shows its source and age. Old prices look old. Bundled entries are rough samples, not live store prices.'
      ),
      h('h3', {}, 'Quantity, units and per piece'),
      h(
        'p',
        {},
        'Open an item and use the quantity stepper or type a number. The live line total under the quantity and the trip total scale automatically. Price history keeps the price per unit, not the line total.'
      ),
      h(
        'p',
        {},
        'Tap the unit chip next to the price to choose each, per kg, per 100g, or the item’s per-pack unit. Switching per kg ↔ per 100g converts price and quantity together (₱110/kg becomes ₱11 per 100g, and 1 kg becomes 10 × 100g). The chosen unit is remembered for that item at that store. Unit hints in quick-add still work: “banana pc”, “3 bananas”, “2 kg rice”, or “500g ham”. Per-piece, per-kg, and per-pack prices are kept apart.'
      ),
      h('h3', {}, 'Cost per meal'),
      h(
        'p',
        {},
        'In the meal-cost section, choose whether the price is for one piece or one pack. This works for any item: eggs, pandesal, vegetables sold by piece, or pack-priced hotdogs. Per-piece pricing calculates pack price = price × pieces per pack. The result always shows the calculated pack price, meals per pack, and cost per meal.'
      ),
      h('h3', {}, 'Just today or new normal?'),
      h(
        'p',
        {},
        'A sale price is usually just for today. “Save as new normal” remembers it for next time; “Just today” does not.'
      ),
      h('h3', {}, 'What “Done shopping” does'),
      h(
        'p',
        {},
        'It saves the actual price of every bought item to your history, archives the trip, and starts a fresh list. Unbought items can carry over.'
      ),
      h('h3', {}, 'History and backups'),
      h(
        'p',
        {},
        'Trip history lists finished trips with their receipts and budget result. Price trends shows what you paid over time. Export a JSON backup before clearing browser data or moving to a new phone.'
      ),
      h('h3', {}, 'Offline and private'),
      h(
        'p',
        {},
        'Everything is stored on this phone. There is no account, no sync, and no network request. The app works with mobile data off.'
      ),
      h('h3', {}, 'Install it'),
      h(
        'p',
        {},
        'In Chrome, open the browser menu and choose “Add to Home screen” (or “Install app”). It then opens full screen like a normal app.'
      ),
      h('p', { class: 'note' }, note)
    );

    openSheet(h('div', {}, sheetHead('How this works'), help));
  }

  function confirmSheet(options) {
    const form = h(
      'form',
      {},
      h('p', { class: 'sheet-sub' }, options.message),
      h(
        'div',
        { class: 'sheet-actions' },
        h('button', { class: 'btn btn-ghost', type: 'button', onclick: closeSheet }, 'Cancel'),
        h(
          'button',
          { class: 'btn ' + (options.danger ? 'btn-danger' : 'btn-primary'), type: 'submit' },
          options.confirmLabel
        )
      )
    );
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      options.onConfirm();
    });
    openSheet(h('div', {}, sheetHead(options.title), form));
  }

  async function installApp() {
    if (!ui.deferredPrompt) return;
    const prompt = ui.deferredPrompt;
    ui.deferredPrompt = null;
    prompt.prompt();
    try {
      await prompt.userChoice;
    } catch (err) {
      /* ignore */
    }
    closeSheet();
  }

  /* ------------------------------------------------------------------ *
   * Toast
   * ------------------------------------------------------------------ */

  function toast(message, actionLabel, onAction) {
    clearTimeout(ui.toastTimer);
    el.toast.textContent = '';
    el.toast.appendChild(h('span', {}, message));
    if (actionLabel) {
      const action = h('button', { class: 'toast-action', type: 'button' }, actionLabel);
      action.addEventListener('click', function () {
        hideToast();
        if (onAction) onAction();
      });
      el.toast.appendChild(action);
    }
    el.toast.hidden = false;
    ui.toastTimer = setTimeout(hideToast, actionLabel ? 6000 : 3200);
  }

  function hideToast() {
    clearTimeout(ui.toastTimer);
    el.toast.hidden = true;
    el.toast.textContent = '';
  }

  /* ------------------------------------------------------------------ *
   * Events
   * ------------------------------------------------------------------ */

  el.storeChip.addEventListener('click', openStoreSheet);
  el.budgetChip.addEventListener('click', openBudgetSheet);
  el.menuBtn.addEventListener('click', openMenu);
  el.doneBtn.addEventListener('click', openFinishSheet);
  el.buyAgainBtn.addEventListener('click', buyAgain);
  el.scrim.addEventListener('click', closeSheet);

  el.addForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    addFromInputs();
  });

  el.nameInput.addEventListener('input', function () {
    ui.picked = null;
    renderSuggestions();
  });
  el.nameInput.addEventListener('focus', renderSuggestions);
  el.nameInput.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') hideSuggestions();
    if (ev.key === 'ArrowDown' && !el.suggestions.hidden) {
      ev.preventDefault();
      const first = el.suggestions.querySelector('.suggestion');
      if (first) first.focus();
    }
  });

  el.priceInput.addEventListener('focus', hideSuggestions);
  el.priceInput.addEventListener('input', function () { ui.picked = null; });

  el.suggestions.addEventListener('keydown', function (ev) {
    const buttons = Array.prototype.slice.call(
      el.suggestions.querySelectorAll('.suggestion')
    );
    const index = buttons.indexOf(document.activeElement);
    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      const next = buttons[index + 1] || buttons[0];
      if (next) next.focus();
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      if (index <= 0) el.nameInput.focus();
      else buttons[index - 1].focus();
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      hideSuggestions();
      el.nameInput.focus();
    }
  });

  document.addEventListener('pointerdown', function (ev) {
    if (el.suggestions.hidden) return;
    if (!el.quickadd.contains(ev.target)) hideSuggestions();
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Tab' && ui.sheetOpen) {
      const nodes = focusableIn(el.sheet);
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (ev.shiftKey && (document.activeElement === first || !el.sheet.contains(document.activeElement))) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && document.activeElement === last) {
        ev.preventDefault();
        first.focus();
      }
      return;
    }
    if (ev.key !== 'Escape') return;
    if (ui.sheetOpen) closeSheet();
    else if (!el.historyView.hidden) closeHistory();
    else if (!el.suggestions.hidden) hideSuggestions();
  });

  window.addEventListener('popstate', function () {
    ui.hasModalState = false;
    if (ui.sheetOpen) {
      closeSheet({ fromPop: true });
      if (!el.historyView.hidden) pushModalState();
    } else if (!el.historyView.hidden) {
      closeHistory({ fromPop: true });
    }
  });

  el.historyBack.addEventListener('click', closeHistory);
  el.tripsTab.addEventListener('click', function () {
    ui.historyTab = 'trips';
    renderHistory();
  });
  el.pricesTab.addEventListener('click', function () {
    ui.historyTab = 'prices';
    renderHistory();
  });

  el.list.addEventListener('click', function (ev) {
    const row = ev.target.closest('.row');
    if (!row) return;
    const id = row.dataset.id;
    if (ev.target.closest('.check')) toggleChecked(id);
    else if (ev.target.closest('.price')) {
      if (ui.editingPriceId === id) {
        if (typeof row._commitRowPrice === 'function') row._commitRowPrice(false);
        else {
          ui.editingPriceId = null;
          ui.rowEditMode = 'today';
          render();
        }
      } else {
        startRowPriceEdit(id);
      }
    } else if (ev.target.closest('.row-main')) openEditor(id);
    else if (ev.target.closest('.more-btn')) openRowMenu(id);
  });

  window.addEventListener('beforeinstallprompt', function (ev) {
    ev.preventDefault();
    ui.deferredPrompt = ev;
  });
  window.addEventListener('appinstalled', function () {
    ui.deferredPrompt = null;
  });

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function (err) {
        console.warn('Service worker registration failed.', err);
      });
    });
  }

  hydrateStaticIcons();
  applyTheme();
  render();
})();
