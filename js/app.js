/*
 * Grocery Budget App — Phase 1 UI
 * Vanilla JS, no framework, no network. All data lives in localStorage.
 */
(function () {
  'use strict';

  const core = window.GroceryCore;
  const DA = window.DA_PRICES || { items: [], note: '', label: 'DA estimate · NCR' };
  const COMMON = window.COMMON_ITEMS || { items: [], note: '', label: 'Typical NCR supermarket price' };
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
            const qty = Number.isFinite(qtyRaw) && qtyRaw > 0 ? Math.min(999, Math.round(qtyRaw)) : 1;
            const price = numOrNull(item.price);
            const lineTotal =
              numOrNull(item.lineTotal) != null
                ? numOrNull(item.lineTotal)
                : price != null
                  ? core.round2(price * qty)
                  : null;
            return {
              name: String(item.name).trim(),
              price: price,
              qty: qty,
              lineTotal: lineTotal,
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

  function normalizeEntry(raw) {
    const name = String(raw && raw.name != null ? raw.name : '').trim();
    const rawQty = raw && Number(raw.qty);
    return {
      id: raw && raw.id ? raw.id : uid('e'),
      name: name,
      key: core.keyOf(name),
      qty: Number.isFinite(rawQty) && rawQty > 0 ? Math.min(999, Math.round(rawQty)) : 1,
      unit: raw && raw.unit ? String(raw.unit) : unitForName(name),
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
              return {
                id: p.id || uid('h'),
                name: String(p.name),
                key: core.keyOf(p.name),
                storeId: p.storeId || null,
                price: Number(p.price),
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

  function categoryFor(name) {
    const k = core.keyOf(name);
    if (!k) return 'tag';
    if (/(sardine|tuna|corned|canned|can )/.test(k)) return 'can';
    if (/(hotdog|sausage|longganisa|tocino|ham|bacon|nugget|siomai|pork|beef|chicken|kasim|liempo|meat)/.test(k)) {
      return 'meat';
    }
    if (/(fish|tilapia|bangus|galunggong|tamban|squid|pusit|shrimp|hipon)/.test(k)) return 'fish';
    if (/(^| )eggs?( |$)|itlog/.test(k)) return 'egg';
    if (/(milk|cheese|butter|margarine|yogurt)/.test(k)) return 'cup';
    if (/(noodle|canton|pancit|mami|pasta|spaghetti)/.test(k)) return 'noodles';
    if (/(bread|pandesal|loaf)/.test(k)) return 'bread';
    if (/(coffee|juice|soda|water|tea|chocolate drink|milo|drink)/.test(k)) return 'cup';
    if (/(chips|snack|candy|cookie|biscuit|cracker|peanut|nuts|ice cream|cereal)/.test(k)) {
      return 'snack';
    }
    if (/(soap|shampoo|tooth|detergent|conditioner|dishwash|tissue|alcohol|sanitizer|deodorant|lotion|pad|diaper|bleach|sponge|garbage)/.test(k)) {
      return 'household';
    }
    if (/(rice|oil|sugar|salt|sauce|vinegar|flour|munggo|monggo|seasoning|pepper|mayo|ketchup|spread)/.test(k)) {
      return 'pantry';
    }
    if (/(tomato|potato|carrot|cabbage|pechay|kangkong|eggplant|squash|beans|calamansi|banana|apple|mango|fruit|vegetable|sibuyas|bawang|luya|talong|kalabasa|sitaw|onion|garlic|ginger)/.test(k)) {
      return 'leaf';
    }
    return 'tag';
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
    const u = String(unit || '').toLowerCase();
    return u === 'pc' || u === 'pcs' || u === 'piece' || u === 'pieces';
  }

  function unitEachLabel(unit, pricedPer) {
    if (pricedPer === 'piece') return 'each';
    if (pricedPer === 'pack') return 'each pack';
    if (!unit || isPieceUnit(unit)) return 'each';
    if (String(unit).toLowerCase() === 'kg' || String(unit).toLowerCase() === 'l') {
      return 'per ' + unit;
    }
    return 'each ' + unit;
  }

  function priceFieldLabel(unit, checked, pricedPer) {
    let suffix;
    if (pricedPer === 'piece') suffix = 'each';
    else if (pricedPer === 'pack') suffix = 'per pack';
    else if (!unit || isPieceUnit(unit)) suffix = 'each';
    else suffix = 'per ' + unit;
    return (checked ? 'Actual price ' : 'Price ') + suffix;
  }

  function qtyPresets(name) {
    const k = core.keyOf(name);
    if (/(^| )eggs?( |$)|itlog/.test(k)) return [1, 6, 12, 30];
    if (/pandesal|bread roll/.test(k)) return [1, 5, 10, 20];
    if (/(can|canned|sardine|tuna|corned|noodle|canton|pancit|coffee|sachet|juice|soap|shampoo|detergent)/.test(k)) {
      return [1, 3, 6, 12];
    }
    if (/(hotdog|sausage|longganisa|tocino|nugget|siomai|ham)/.test(k)) {
      return [1, 2, 3, 6];
    }
    return [1, 2, 3, 6];
  }

  function catalogSourceLabel(type) {
    return type === 'common' ? 'Typical price · NCR' : 'DA estimate · NCR';
  }

  function formatMeals(n) {
    const rounded = Math.round(n * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  }

  function addPricePoint(name, key, storeId, price, at) {
    state.history = core.addHistory(
      state.history,
      {
        id: uid('h'),
        name: name,
        key: key || core.keyOf(name),
        storeId: storeId,
        price: price,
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

    const week = core.weekTotals({
      trips: state.trips,
      entries: state.list.entries,
      weekStart: core.startOfWeek(Date.now(), 1),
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

    el.listCount.textContent =
      entries.length === 1 ? '1 item' : entries.length + ' items';

    el.listHint.textContent = '';
    const hints = [];
    if (totals.unpriced > 0) {
      hints.push(totals.unpriced + ' unpriced');
    } else {
      hints.push('price is optional');
    }
    if (totals.checkedCount > 0) hints.push(totals.checkedCount + ' bought');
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

  function rowFor(entry) {
    const line = core.entryLinePrice(entry);
    const stale = isEntryStale(entry);
    const flash = ui.flashId === entry.id;
    const row = h('li', {
      class:
        'row' +
        (entry.checked ? ' checked' : '') +
        (stale ? ' stale' : '') +
        (flash ? ' flash' : ''),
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
        icon(entry.checked ? 'check' : categoryFor(entry.name))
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
          'aria-label': 'Edit price and quantity for ' + entry.name,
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
    return row;
  }

  function metaFor(entry) {
    const bits = [];
    const unitPrice = core.entryPrice(entry);
    const qty = Number(entry.qty) > 0 ? Number(entry.qty) : 1;
    if (qty > 1) {
      bits.push(
        '×' +
          qty +
          (unitPrice != null
            ? ' · ' +
              core.formatPeso(unitPrice) +
              ' ' +
              unitEachLabel(entry.unit, entry.pack && entry.pack.pricedPer)
            : '')
      );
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
        unit: entry.unit,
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
    if (!source) return 'no price yet';
    if (source.type === 'store') {
      return (
        'your price · ' +
        storeShort(source.storeId) +
        (source.at ? ' · ' + core.relativeAge(source.at) : '')
      );
    }
    if (source.type === 'high') {
      return (
        (source.count === 1 ? 'your last price' : 'your high of ' + (source.count || 3)) +
        (source.at ? ' · ' + core.relativeAge(source.at) : '')
      );
    }
    if (source.type === 'da' || source.type === 'common') {
      return catalogSourceLabel(source.type);
    }
    return 'price set';
  }

  function renderSuggestions() {
    const query = el.nameInput.value.trim();
    const excludeKeys = state.list.entries.map(function (e) { return e.key; });
    const items = query
      ? core.suggest({
          query: query,
          history: state.history,
          catalogItems: CATALOG,
          storeId: currentStoreId(),
          excludeKeys: excludeKeys,
          limit: 6,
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
      const stale = isSourceStale(item.source);
      const button = h(
        'button',
        { class: 'suggestion', type: 'button' },
        h(
          'span',
          { class: 'sugg-main' },
          h('span', { class: 'sugg-name' }, item.name),
          h(
            'span',
            { class: 'sugg-meta' + (stale ? ' stale' : '') },
            suggestionMeta(item) + (stale ? ' · old' : '')
          )
        ),
        h(
          'span',
          { class: 'sugg-price' + (stale ? ' stale' : '') },
          item.price == null ? '—' : core.formatPeso(item.price)
        )
      );
      button.addEventListener('click', function () { pickSuggestion(item); });
      el.suggestions.appendChild(button);
    });

    el.suggestions.hidden = false;
  }

  function pickSuggestion(item) {
    el.nameInput.value = item.name;
    el.priceInput.value = item.price == null ? '' : String(item.price);
    ui.picked =
      item.price == null
        ? null
        : { key: item.key, price: item.price, source: item.source };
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
    const name = el.nameInput.value.trim().replace(/\s+/g, ' ');
    if (!name) {
      el.nameInput.focus();
      return;
    }

    const key = core.keyOf(name);
    const typed = core.parsePrice(el.priceInput.value);
    const existing = key
      ? state.list.entries.find(function (e) {
          return e.key === key && !e.checked;
        })
      : null;

    if (existing) {
      existing.qty = Math.min(999, (Number(existing.qty) || 1) + 1);
      if (
        typed != null &&
        !(ui.picked && ui.picked.key === key && ui.picked.price === typed)
      ) {
        existing.est = typed;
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
      toast('Updated ' + existing.name + ' (×' + existing.qty + ')');
      return;
    }

    let est = null;
    let source = null;

    if (typed != null) {
      est = typed;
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
      qty: 1,
      unit: unitForName(name),
      est: est,
      estSource: source,
      actual: null,
      checked: false,
      pack: rememberedPack,
    };
    state.list.entries.push(entry);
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
    if (source.type === 'da') return 'DA estimate (NCR), top of the range. Bundled sample, not live.';
    if (source.type === 'common') {
      return 'Typical NCR supermarket price. Bundled starter estimate, not live or store-specific.';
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
    let applyMode = 'today';
    let priceTouched = false;
    let liveSource = entry.estSource;
    let qty = Number(entry.qty) > 0 ? Math.round(Number(entry.qty)) : 1;
    let pricedPer =
      entry.pack && (entry.pack.pricedPer === 'piece' || entry.pack.pricedPer === 'pack')
        ? entry.pack.pricedPer
        : null;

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
      value: originalPrice == null ? '' : String(originalPrice),
      'aria-label': 'Price',
      autocomplete: 'off',
    });

    const sourceNote = h('p', { class: 'source-note' }, sourceText(entry));
    const priceLabel = h(
      'span',
      { class: 'field-label' },
      priceFieldLabel(entry.unit, checked, pricedPer)
    );

    const qtyInput = h('input', {
      class: 'qty-input',
      type: 'text',
      inputmode: 'numeric',
      value: String(qty),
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
    const qtyPresetWrap = h('div', { class: 'qty-presets' });
    const lineTotal = h('p', { class: 'line-total' });
    const qtyBlock = h(
      'div',
      { class: 'qty-block' },
      h('span', { class: 'field-label' }, 'Quantity'),
      h('div', { class: 'qty-row' }, qtyMinus, qtyInput, qtyPlus),
      qtyPresetWrap,
      lineTotal
    );

    function presetLabel(value) {
      const k = core.keyOf(nameInput.value);
      if (/(^| )eggs?( |$)|itlog/.test(k)) {
        if (value === 12) return 'Dozen 12';
        if (value === 30) return 'Tray 30';
      }
      return '×' + value;
    }

    function setQty(value) {
      const n = Math.round(Number(value));
      qty = Number.isFinite(n) && n > 0 ? Math.min(999, n) : 1;
      qtyInput.value = String(qty);
      renderQtyPresets();
      refresh();
    }

    function renderQtyPresets() {
      qtyPresetWrap.textContent = '';
      qtyPresets(nameInput.value).forEach(function (value) {
        const button = h(
          'button',
          {
            class: 'qty-preset' + (value === qty ? ' on' : ''),
            type: 'button',
            'aria-pressed': value === qty ? 'true' : 'false',
          },
          presetLabel(value)
        );
        button.addEventListener('click', function () { setQty(value); });
        qtyPresetWrap.appendChild(button);
      });
    }

    qtyMinus.addEventListener('click', function () { setQty(qty - 1); });
    qtyPlus.addEventListener('click', function () { setQty(qty + 1); });
    qtyInput.addEventListener('input', function () {
      const n = Number(qtyInput.value);
      if (Number.isFinite(n) && n > 0) {
        qty = Math.min(999, Math.round(n));
        renderQtyPresets();
        refresh();
      }
    });
    qtyInput.addEventListener('blur', function () { setQty(qtyInput.value); });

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
      const price = core.parsePrice(priceInput.value);
      const currentUnit = unitForName(nameInput.value) || entry.unit;
      const effectiveBasis =
        pricedPer || (isPieceUnit(currentUnit) ? 'piece' : 'pack');
      const differs = (price == null ? null : price) !== (originalPrice == null ? null : originalPrice);
      segWrap.hidden = checked || !differs;
      priceLabel.textContent = priceFieldLabel(currentUnit, checked, pricedPer);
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
          document.createTextNode(qty + ' × ' + core.formatPeso(price) + ' = ')
        );
        lineTotal.appendChild(h('b', {}, core.formatPeso(core.round2(price * qty))));
      }

      const meal = core.mealCostForEntry({
        unitPrice: price,
        unit: currentUnit,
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

    const steps = [-5, -1, 1, 5].map(function (amount) {
      const label = (amount > 0 ? '+' : '−') + Math.abs(amount);
      const button = h(
        'button',
        { class: 'step-btn', type: 'button', 'data-step': amount },
        label
      );
      button.addEventListener('click', function () {
        const current = core.parsePrice(priceInput.value) || 0;
        const next = Math.max(0, Math.round((current + amount) * 100) / 100);
        priceTouched = true;
        priceInput.value = String(next);
        refresh();
      });
      return button;
    });

    priceInput.addEventListener('input', function () {
      priceTouched = true;
      refresh();
    });
    pppInput.addEventListener('input', refresh);
    ppmInput.addEventListener('input', refresh);
    nameInput.addEventListener('input', function () {
      renderQtyPresets();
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
        });
        priceInput.value = found.price == null ? '' : String(found.price);
        liveSource = found.source;
        sourceNote.textContent = sourceText({
          checked: false,
          est: found.price,
          estSource: found.source,
        });
      }
      refresh();
    });

    const recentPoints = state.history
      .filter(function (p) {
        return (p.key || core.keyOf(p.name)) === entry.key;
      })
      .slice(0, 3);

    const recent = recentPoints.length
      ? h(
          'div',
          { class: 'recent' },
          h('p', { class: 'recent-title' }, 'Your recent prices'),
          recentPoints.map(function (p) {
            return h(
              'div',
              { class: 'recent-row' },
              h('span', {}, storeName(p.storeId) + ' · ' + core.relativeAge(p.at)),
              h('b', {}, core.formatPeso(p.price))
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
        priceInput,
        h('div', { class: 'steps' }, steps),
        sourceNote
      ),
      qtyBlock,
      segWrap,
      packDetails,
      recent,
      h('div', { class: 'sheet-actions' }, deleteButton, saveButton)
    );

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      const name = nameInput.value.trim().replace(/\s+/g, ' ');
      if (!name) {
        nameInput.classList.add('invalid');
        nameInput.focus();
        setTimeout(function () { nameInput.classList.remove('invalid'); }, 500);
        return;
      }

      const newKey = core.keyOf(name);
      const nameChanged = newKey !== entry.key;
      const price = core.parsePrice(priceInput.value);
      const changed = (price == null ? null : price) !== (originalPrice == null ? null : originalPrice);
      const qtyValue = Math.round(Number(qtyInput.value));
      qty = Number.isFinite(qtyValue) && qtyValue > 0 ? Math.min(999, qtyValue) : qty;

      entry.name = name;
      entry.key = newKey;
      entry.qty = qty;
      entry.unit = unitForName(name) || entry.unit;

      if (entry.checked) {
        entry.actual = price;
      } else {
        entry.est = price;
        if (price == null) {
          entry.estSource = null;
        } else if (changed) {
          if (applyMode === 'normal') {
            addPricePoint(name, newKey, currentStoreId(), price);
            entry.estSource = { type: 'store', at: Date.now(), storeId: currentStoreId() };
          } else if (nameChanged && !priceTouched && liveSource) {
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

      save();
      closeSheet();
      render();
    });

    renderQtyPresets();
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

    const form = h(
      'form',
      {},
      field('Weekly budget', input),
      h('div', { class: 'presets' }, presets),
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

    const keepInput = h('input', { type: 'checkbox', checked: left > 0 });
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
            (units !== bought ? ' · ' + units + ' units' : '')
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
          addPricePoint(entry.name, entry.key, currentStoreId(), unit, now);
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
            unit == null ? 'unpriced' : qty + ' × ' + core.formatPeso(unit) + ' each'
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
        const existingKeys = new Set(state.list.entries.map(function (e) { return e.key; }));
        let added = 0;
        items.forEach(function (item) {
          const name = String(item.name || '').trim();
          const key = core.keyOf(name);
          if (!key || existingKeys.has(key)) return;
          existingKeys.add(key);
          const found = core.estimateFor({
            name: name,
            storeId: currentStoreId(),
            history: state.history,
            catalogItems: CATALOG,
          });
          const rememberedPack =
            state.packs && state.packs[key] ? normalizePack(state.packs[key]) : null;
          state.list.entries.push({
            id: uid('e'),
            name: name,
            key: key,
            qty: Number(item.qty) > 0 ? Math.min(999, Math.round(Number(item.qty))) : 1,
            unit: unitForName(name),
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
                  (units !== items.length ? ' · ' + units + ' units' : '')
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
    state.history.forEach(function (point) {
      const key = point.key || core.keyOf(point.name);
      if (!key) return;
      let list = groups.get(key);
      if (!list) {
        list = [];
        groups.set(key, list);
      }
      list.push(point);
    });

    const items = Array.from(groups.values())
      .map(function (points) {
        points.sort(function (a, b) { return b.at - a.at; });
        return { name: points[0].name, points: points };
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
            h('span', { class: 'check' }, icon(categoryFor(item.name))),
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
    const payload = {
      app: 'grocery-list',
      version: 1,
      exportedAt: new Date().toISOString(),
      data: state,
    };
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
          const parsed = JSON.parse(text);
          const data = parsed && parsed.data ? parsed.data : parsed;
          if (
            !data ||
            typeof data !== 'object' ||
            (!data.list && !data.history && !data.trips && !data.stores)
          ) {
            throw new Error('Not a grocery backup');
          }
          const preview = sanitize(data);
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
        h('li', {}, 'The top of the DA NCR range for raw goods.'),
        h('li', {}, 'A typical NCR supermarket price for packaged staples.'),
        h('li', {}, 'Blank, with “unpriced” shown in the total.')
      ),
      h(
        'p',
        {},
        'Every price shows its source and age. Old prices look old. DA and “Typical price” entries are bundled samples, not live store prices.'
      ),
      h('h3', {}, 'Quantity and packs'),
      h(
        'p',
        {},
        'Open an item and use the quantity stepper or presets (for eggs: 6, a dozen, or a 30-piece tray). The line total and the trip total scale automatically. Price history keeps the price per unit, not the line total.'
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
    else if (ev.target.closest('.price') || ev.target.closest('.row-main')) openEditor(id);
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
