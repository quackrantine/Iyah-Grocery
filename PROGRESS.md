# Progress log — Grocery Budget App

Last updated: 2026-12-18 (Phase 1.5 feature batch: labels, backup round-trip, Buy again, row price edit, name hygiene, snack total)

This file is the handoff note. If the current AI runs out of context/limits, read this
first, then `grocery-app-architecture.md` and `README.md`. Keep this file updated.

---

## 1. Current status

**Phase 1.5 PWA is complete, enhanced, and ready for a real shopping trip.**

The user chose a Web/PWA prototype before native Android. The app is a static,
offline-first single-page app in this folder. It has no backend and no network calls.
The native Kotlin/Compose/Room app has **not** been started.

Phase 1.5 added:
- Quantity/pack multipliers with a stepper and number box.
- An expanded common-items catalog: 64 packaged/student/toiletry estimates, on top of
  32 DA raw goods.
- Light mode as the default, dark mode as an optional Appearance setting.
- De-duplicated Options menu (Done shopping, store, and budget no longer repeat there).
- Inline SVG icons for store, budget, item categories, checkmarks, menu actions, history.
- Trip History screen with receipts, budget comparison, and per-item price trends.
- JSON export/import backup.

Phase 1.5 feature batch (2026-12-18):
- **Catalog labels & pack sizes**: every bundled catalog price (DA raw goods and common
  packaged staples) is labeled **Rough estimate** via `core.catalogSourceLabel`;
  “Typical price · NCR” and “DA estimate · NCR” are gone from the app. Suggestion
  subtitles include the catalog `packSize` when available (e.g.
  “Rough estimate · 500g”).
- **Suggestions with same-store history**: when the user has price history for an item
  at the selected store, the suggestion subtitle shows **Last paid · date** (plus pack
  size) and those suggestions rank first. The add flow is unchanged.
- **Plain names & plural-insensitive matching**: `core.plainName` strips unit suffixes
  such as `(per pack)` / `(kg)` from stored names (descriptive parentheses like
  `Bangus (milkfish)` stay). `core.keyOf` ignores case, accents, punctuation, extra
  spaces, and simple plurals (`Hotdog`, `hotdogs`, `HOTDOG ` all key to `hotdog`), with
  an irregular-plural list (tomatoes, cookies, etc.) and keep-singular list (rice,
  glass, bigas, patis, …). `state.migrations.nameMerge` marks the one-time migration:
  `core.migrateItemData` merges duplicate entries by item + price basis, merges packs
  and per-store unit memory, and re-keys every history point without dropping any.
  The migration runs inside `sanitize()` for existing data and is idempotent.
- **Buy again**: the list screen shows a **Buy again** button whenever the latest
  finished trip has items. Tapping it (no confirmation) copies that trip’s items into
  the current list with the last paid unit prices and store source timestamp, skipping
  items already on the list (matched with `core.keyOf`). Handled by
  `core.latestTrip` + `core.buyAgainPlan`.
- **Inline row price editing**: tapping the price on a list row opens a compact editor
  inside the row (no edit sheet) with −/+ buttons, a numeric price field, and a
  Just today / Save as new normal toggle that defaults to **Just today** so a row edit
  commits in one action without overwriting the saved normal price. Typing + Enter,
  blur, or tapping the price again commits; Escape closes without saving. Checked
  items edit their actual price. `core.rowPriceEdit` and `core.stepPrice` implement the
  logic; weight-display prices convert back to canonical per-kg values.
- **Snacks this week**: the budget sheet adds one line, `Snacks this week: ₱X`, using
  existing snack categories from this week’s archived trips and checked list items
  (`core.snackWeekTotal`). No new screen or separate snack budget.
- **Backup helpers**: `core.buildBackup` / `core.parseBackup` own the JSON envelope and
  validation; `exportBackup()` and `openBackupSheet()` use them. Verified in-browser
  round trip: export → clear site data → reload (fresh defaults) → import file →
  confirm Replace data → list items, prices, stores, units, budget, price history, and
  trip history restored, with Buy again visible again.
- **Done shopping fresh-list fix**: “Start a new list” showed “New list ready” but left
  every item in place because the keep-unpurchased checkbox defaulted to on even when
  nothing was marked bought. It now defaults off when no items are bought (fresh empty
  list), and stays on when a trip is saved so unbought items still carry over.
- **Clearer check-off affordance**: the category icon button now carries a small
  visible checkbox-with-tick badge (`.check-badge`), and the list header shows “tap
  icon to mark bought” until the first item is checked off. Tapping the icon swaps to
  the green checkmark as before; no extra taps were added to any flow.
- **Cache**: `CACHE_VERSION = 'grocery-v26'`.

Phase 1.5 polish & bug fixes (2026-11-27):
- **Visibly stale prices (`isStale`)**: prices 30+ days old are flagged in `core.js`
  and styled in amber/dashed chips in rows, autocomplete, and editor estimate details.
- **Persistent meal-cost (`pack`) defaults**: `state.packs[key]` remembers
  `piecesPerPack`, `piecesPerMeal`, and `pricedPer` across trips and when copying
  items from past receipts.
- **Price bases are isolated: weight, per piece, or native pack/can**: switching
  bases never silently reinterprets a price: a ₱190 pack becomes an empty
  per-piece/per-weight field instead of ₱190 each, and switching back restores the
  saved native price/qty. Per-piece, per-kg/per-100g, and per-pack prices are stored
  separately in history, so they never overwrite each other.
  - `normalizePriceUnit(rawPriceUnit)` accepts `'kg'`, `'100g'`, and `'pc'`; legacy
    `'g'` maps to `'100g'`.
  - `canonicalWeightUnit(baseUnit)` defaults to `'kg'` for non-weight items switching to 100g/kg.
  - `entryBasisFor(unit, priceUnit)` returns `'weight' | 'pc' | 'base'`; history points
    use `unitBasis: 'weight' | 'pc' | null` (null = native pack/can).
  - `estimateFor` accepts `unitBasis: 'weight' | 'pc' | 'base'` and never lets a
    pack/can price leak into a piece/kg lookup (or vice versa). A bare name lookup with
    no unit context still returns the DA price without a basis filter.
  - `suggest`/`frequentSuggestions` preview the catalog item's natural basis when no
    unit hint is typed, so a newer per-piece history point cannot masquerade as the
    pack/kg price. A hint (`hotdog pc`, `500g mango`) overrides it.
  - `parseQuickAdd` returns `{ name, qty, priceUnit, pieceHint, explicitPiece, weightHint }`;
    handles weight hints (`mango g`, `500g mango`, `2 kg rice`) and piece hints
    (`banana pc`, `3 bananas`, `4x banana`, `5 pcs tomatoes`); leaves hyphenated product
    names (`3-in-1 coffee`) intact.
- **Item category icons + PWA icon set**: `core.itemCategory(name)` maps item names
  by keyword to 15 icon categories (eggs, meat, hotdog/processed meat, fish, rice,
  noodles, canned goods, vegetables, fruit, dairy, bread, snacks, drinks, condiments,
  household). `js/icons.js` adds simple inline SVG paths for hotdog, rice, fruit,
  dairy, drinks, and condiments (reusing egg, meat, fish, leaf, can, noodles, bread,
  snack, household). List rows and autocomplete suggestions show the category icon at
  the left; unknown items show a deterministic colored letter circle, 6 palette slots,
  from `fallbackLetter`/`fallbackColorIndex`. No network requests and no per-item
  images, and the add flow is unchanged. `manifest.webmanifest` now has `id`, `lang`,
  `dir`, and categories, with 192, 512, and maskable 512 icons plus `theme_color`
  `#f4f2ec`; `index.html` links the SVG favicon, 192 PNG icon, apple touch icon, and
  theme-color meta.
- **Edit sheet redesign**: the price is a visible numeric field (tap to type) with one
  tappable **unit chip** beside it. The chip offers **each**, **per kg**, **per 100g**,
  and the item's native **per pack/can** unit. kg↔100g converts price and quantity
  (₱110/kg ↔ ₱11/100g; 1 kg ↔ 10 × 100g). The chosen unit is remembered per item and
  store in `state.units[storeId][key]`, and new adds use that memory. Quantity presets
  were removed; the stepper, number box, and live line total under the quantity
  remain. The source note is now a short **Estimate** row with an info tap that expands
  the full source/age text. Legacy `priceUnit: 'g'` entries display as per 100g while
  their canonical per-kg values stay unchanged.
- **Editor name-change fix**: renaming an item in `openEditor` now live-refreshes
  unit labels, piece/pack basis, meal cost, and non-manual price estimates, and
  highlights the per-meal cost with `<strong>`.
- **Zero-query frequent items & duplicate guard**: focusing an empty Add input shows
  the top 5 frequent history items (`frequentSuggestions`); adding an unbought item
  already on the list increments its quantity and flashes the row instead of creating
  a duplicate.
- **Bought-at-bottom toggle**: `.list-head` offers a **Move bought down** toggle
  (`settings.boughtLast`) when a list has both bought and unbought items.
- **Store & history management**: stores can be renamed or deleted (minimum 1 store);
  past receipts have **Copy items to current list**; Price Trends lets you delete an
  erroneous price point with Undo.
- **Backup & storage resilience**: `sanitize()` normalizes `trips` and `packs`,
  `save()` surfaces storage errors via toast, and `exportBackup()` uses native
  `navigator.share` on supported phones before falling back to file download.
- **Service worker & mobile accessibility**: `sw.js` bumped to `grocery-v23` at the time (now `grocery-v26`) and
  wraps background network revalidation in `event.waitUntil(...)` synchronously;
  Android back button (`popstate`) closes active sheets/History, `#sheet` traps `Tab`
  focus and uses dynamic `aria-labelledby`, and `#app` sets `aria-hidden` when covered.

What was verified (2026-12-18):
- 44/44 pure-logic tests pass (`node --test tests/core.test.js`).
- `node --check` passes on all JS: `js/app.js`, `js/core.js`, `js/common-items.js`,
  `js/da-prices.js`, `js/icons.js`, `sw.js`, and `tests/core.test.js`.
- Browser (in-app Chromium at http://127.0.0.1:4173):
  - “hotdog” suggestion shows Hotdogs, “Rough estimate · 500g”, ₱190; picking and
    adding creates Hotdogs per pack; adding `HOTDOGS (per pack)` increments the
    existing row’s quantity instead of duplicating, and the name stays plain.
  - Inline row edit: tapping the price opens the in-row editor focused with **Just
    today** selected; typing 175 + Enter sets ₱175 and `estSource.type = 'today'` with
    no history point; choosing Save as new normal then + creates one history point
    (Hotdogs, ₱176, SM) and the suggestion then shows
    “Last paid · Dec 18, 2026 · 500g · per pack” at ₱176.
  - Buy again: after checking off Hotdogs ₱176 and Chips ₱35 and finishing the trip,
    Buy again appears; one tap copies both items with last paid prices and store source
    at the trip end; a second tap leaves the list unchanged and toasts that the items
    are already on the list.
  - Budget sheet shows `Snacks this week: ₱35` after that trip (Chips only, this week).
  - Backup round trip: added Puregold and set budget ₱2,000; exported via
    **Export backup**, cleared localStorage/sessionStorage/caches/service worker/IDB and
    reloaded (fresh defaults: 0 rows, Week ₱1,500, SM Markets, Buy again hidden);
    imported the exported file via **Import backup** → confirmation showed “2 list
    item(s), 3 price points, and 1 trip(s)” → Replace data restored both list items and
    prices, stores including Puregold, selected store, budget ₱2,000, unit memory,
    3 price-history points, and the 1 trip with its 2 items.
  - Check-off affordance: with items and none bought, the list header reads “tap icon
    to mark bought” and each row’s icon shows the 18px checkbox badge; tapping marks
    the row bought (green check icon, badge hidden) and the hint updates.
  - Done shopping fix: with 0 bought items the keep-unpurchased toggle now defaults
    off, so “Start a new list” really clears the list (0 rows, empty state, ₱0) while
    still allowing manual opt-in; with 1 bought and 1 unbought, it defaults on, saves
    the trip, and carries the unbought item.
- Service worker v26 registers, caches the 13 shell assets, and reloads offline.

What was verified (2026-11-27):
- 34/34 pure-logic tests passed at that time (now 44/44).
- `node --check` passes on `js/core.js`, `js/app.js`, `js/da-prices.js`,
  `js/common-items.js`, `js/icons.js`, and `sw.js`.
- Root bug fixed: `estimateFor` without an explicit `unit`/`priceUnit`/`unitBasis` now
  returns `targetBasis: null`, so DA-only suggestions (e.g. "sibuyas → Red onions ₱180")
  correctly pass the basis filter instead of being silently dropped.
- `parseQuickAdd` test updated to match new return shape
  `{ name, qty, priceUnit, pieceHint, explicitPiece, weightHint }`.
- Quick-add hints verified in the UI: “5 pcs tomatoes” → qty 5 per pc (unpriced,
  “no price yet · per pc”); “2 kg sugar” → qty 2 at ₱90/kg (₱180); “banana pc” →
  unpriced each; “500g Potatoes” → 0.5 kg at ₱0.12/g (₱60). Suggestions show
  “per pc” / “per g” / “per kg” and do not apply a per-kg DA price to a per-piece item.
- Per-piece and per-kg entries for the same name stay separate (Tomatoes pc ×8 and
  kg ×2). Finish-trip receipts show “5 × ₱15 each”; Copy-from-trip restores the pc
  basis and estimate.
- Fixed the unit-aware meal cost: 12 eggs at ₱12 each, 12 per pack, 1 per meal now
  shows Pack ₱144 · 12 meals · ₱12/meal (previously ₱1/meal). Pack-priced hotdogs
  still use ₱190 as the pack price (11 meals, ₱17.27/meal).
- Meal cost is generic, not egg-specific: the optional section now has a
  **One piece / One pack** price-basis choice. Vegetables, pandesal, eggs, hotdogs,
  or any other item can use either basis; an explicit choice is stored with the item.
- Catalog autocomplete on a fresh-ish list (“hotdog” → Rough estimate · 500g ₱190;
  the label was “Typical price · NCR” before the 2026-12-18 relabel).
- Quantity stepper and line totals (3 × ₱190 = ₱570; line total stays under the quantity).
- Check-off and finish trip preserve unit price in history and line total in receipts.
- History Trips tab: 3 items · 5 units, budget ₱2,000, ₱1,359 under; receipt rows show
  “3 × ₱190 each” and ₱570.
- History Price trends tab: sparklines, latest price, deltas, store/date points.
- Export produced a valid JSON payload; import replaced state (budget 1,234, Test
  Store, dark theme, qty 4 = ₱40) and was then restored from the original backup.
- Per-kg/per-100g switch: Carrots ₱120/kg opens at ₱12/100g, quantity 2.5, line
  “2.5 × ₱12 = ₱30”; switching to kg gives 120 × 0.25. A ₱99/kg item round-trips as
  ₱9.90/100g without drifting. “Save as new normal” at ₱12/100g stores ₱120/kg in
  history. Trip receipts and Copy-from-trip preserve the per-100g display.
- Unit chip verified on weight produce and packaged goods. Switching Carrots from 100g
  to each clears the price with “No per-piece estimate yet” instead of applying the
  per-kg DA price; switching back to kg/100g restores the saved price and quantity.
  Switching Tomatoes from pc (₱15 each) to kg shows the DA ₱70/kg estimate, and
  switching back restores ₱15 each.
- Native pack/can option verified on a hotdog: opens at ₱190 per pack with **per pack**
  in the chip and the “Price applies to” prompt hidden. Switching to each clears to
  “No per-piece estimate yet” (or restores a saved pc price, e.g. ₱9 each); switching
  to kg clears with “No estimate per kg yet”; switching back restores ₱190. A plain
  “hotdog” add stays a separate pack entry (₱190) instead of merging with the pc
  entry (₱9); plain autocomplete previews ₱190 and “hotdog pc” previews ₱9.
- Light default and dark toggle (data-theme + theme-color meta).
- No console errors. No horizontal overflow at 360×640 or 320×568; the price input
  and unit chip stay on one row.
- Edit sheet: price is a bordered numeric input; the unit chip shows each/per kg/per
  100g/per pack. Carrots at ₱120/kg opens as 12 per 100g, quantity 2.5, line
  “2.5 × ₱12 = ₱30”. Switching to per kg gives 120 × 0.25, and back. Switching to
  each clears the price (“No per-piece estimate yet”).
- Per-store unit memory: Carrots at SM saves per kg; Carrots at Palengke saves per 100g.
  Deleting and re-adding Carrots at each store restores that store's unit.
- “500g potatoes” quick-add previews ₱12 per 100g; the added item is 0.5 kg canonical,
  opens at 5 × 100g, and totals ₱60.
- Quantity presets are gone (0 `.qty-preset` nodes); the stepper and number box still
  update the live line total. The **Estimate ⓘ** row expands the full source/age text.
- Pack chip still shows **per pack** for hotdogs and per can/loaf for those units;
  switching to 100g clears the pack price, and switching back restores it.
- Mobile layout: price input + chip stay on one row at 320 px and 360 px; no horizontal
  overflow.
- Test history was cleared before handoff: fresh app has 0 items, SM store, ₱1,500
  budget, no units/history/trips, light theme.
- Service worker v23 at the time (now v26) caches 13 shell assets and controls the page; offline reload with
  the empty state verified.
- Item icons verified in the browser: list rows, autocomplete suggestions, and price
  trend cards render category SVGs; unknown items render the colored letter circle.
  All 96 seeded catalog names map to a category; no console errors; PWA icon files
  are 192×192, 512×512, and 512×512 maskable; manifest parses with the 3 icon entries
  and `theme_color`.

Browser test data was cleared before handoff. The in-app browser now starts fresh:
0 list items, SM Markets / Savemore, ₱1,500 weekly budget, no units, no history, no
trips, light theme. Nothing test-related is in the repo.

## 2. Decisions made by the user (do not re-ask)

| Question | Answer |
|---|---|
| Build target | Web/PWA prototype first (native Android later) |
| Stores to seed | SM Markets / Savemore only (user can add more in-app) |
| Budget period for Phase 1 | Weekly |
| Household size | Just her (servings default to 1 later) |

Phase 1.5 requests from the user:
- Quantity stepper (pack presets were later removed by request), scaling estimates automatically.
- Expand everyday/student catalog beyond DA raw goods.
- Remove duplicate controls, default to high-contrast light mode, add icons.
- Add Trip & Price History view.
- Add Export/Import backup (listed in the requested secondary menu).
- Keep Done shopping as the single primary action below the list.

Phase 1.5 feature batch requests (2026-12-18):
- Relabel bundled catalog prices to “Rough estimate”; show pack size in suggestion
  subtitles; show “Last paid” with date for the selected store and rank those first;
  keep the add flow unchanged.
- Confirm backup export/import both exist and verify an export → clear site data →
  import round trip restores items, prices, stores, units, budget, trip history.
- Add one-tap “Buy again” from the most recent finished trip using last paid prices,
  skipping items already on the list (no confirmation or setup).
- Row-level price editing on the list (inline, defaults to “Just today” so one action
  does not overwrite the saved normal price).
- Plain item names (no unit suffixes) with case/space/plural-insensitive matching and a
  one-time duplicate merge that keeps all price history.
- Show one line `Snacks this week: ₱X` on the budget sheet using existing categories;
  no separate snack budget or screen.
- Keep feature freeze otherwise: no new required fields and no new taps in add,
  check-off, or finish-trip flows.

## 3. Environment facts

- Working dir: `C:\Users\offic\Downloads\GROCERY APP`
- Git repo with baseline commit `e0f9cc1` (`Phase 1.5 PWA`); newer work is uncommitted.
- No Android SDK, Gradle or adb; native app cannot be built here.
- Java 25, Node v24.14.1, Python 3.13.7, Pillow 12.1.1.
- Local QA server: `python -m http.server 4173 --bind 127.0.0.1`.
- Service workers need `http://localhost` or https, not `file://`.
- `node --test tests` fails on this Node version (treats the directory as a module).
  Use `node --test tests/core.test.js`.

## 4. Files

```
index.html                 app shell, header, list, quick add, history screen
css/styles.css             mobile-first styles, light/dark, icons, history, qty
js/core.js                 pure logic, UMD (browser + CommonJS)
js/da-prices.js            32 DA raw-goods sample ranges, labeled Rough estimate
js/common-items.js         64 common packaged/student/toiletry staples with pack sizes, Rough estimate
js/icons.js                inline SVG icon set (window.iconSvg)
js/app.js                  state, localStorage, rendering, sheets, history, backup
sw.js                      offline app shell; CACHE_VERSION = 'grocery-v26'
manifest.webmanifest       PWA metadata, light theme colors
icons/icon-192.png         generated
icons/icon-512.png         generated
icons/icon-maskable-512.png generated
icons/favicon.svg
tests/core.test.js         44 node:test cases
tools/make_icons.py        regenerates PNG icons with Pillow
README.md                  run/install/update/scope notes
PROGRESS.md                this file
```

## 5. Data model (localStorage key `grocery.v1`)

```js
state = {
  version: 1,
  settings: { weekBudget: 1500, storeId: 'sm', theme: 'light', boughtLast: false },
  stores: [{ id: 'sm', name: 'SM Markets / Savemore' }],
  history: [   // real UNIT prices from "new normal" or finished trips
    { id, name, key, storeId, price, unitBasis: 'weight' | 'pc' | null, source: 'manual', at }
  ],
  trips: [     // archived finished trips, newest first, max 52
    {
      id, storeId, startedAt, endedAt,
      actualTotal,              // sum of line totals
      budget,                   // weekly budget at trip time (0 if none)
      boughtCount, totalCount,
      items: [{ name, price, qty, lineTotal, unit, priceUnit }]
    }
  ],
  packs: {     // remembered meal-cost config per normalized item key
    [key]: { piecesPerPack, piecesPerMeal, pricedPer: 'piece' | 'pack' | null }
  },
  units: {     // chosen price unit per item per store
    [storeId]: { [key]: 'pc' | 'kg' | '100g' | 'pack' }
  },
  migrations: { nameMerge: true },   // one-time plain-name/duplicate merge done
  list: {
    id, storeId, createdAt,
    entries: [{
      id, name, key, qty,        // qty >= 1; fractional only for weight mode (0.25 kg = 2.5 × 100g)
      unit,                      // 'pc' | 'pack' | 'can' | 'kg' | ... inferred from the catalog
      priceUnit,                 // 'kg' | '100g' | 'pc' | null (null = native pack/can; legacy 'g' -> '100g')
      est, estSource,            // unit price (canonical per `unit` in weight mode, per piece in pc mode, per pack/can in base mode)
      actual,                    // unit actual price when checked
      checked,
      pack                       // null or { piecesPerPack, piecesPerMeal, pricedPer: 'piece'|'pack'|null }
    }]
  }
}
```

History is capped at 600 points. All writes autosave. `sanitize()` on load repairs
missing/invalid fields, defaults theme to light, and preserves qty. Stored names pass
through `core.plainName` and keys through `core.keyOf` (case/space/plural-insensitive).
`state.migrations.nameMerge` is set after `core.migrateItemData` runs once on older
saved data; it merges duplicate entries per item + basis and re-keys every history
point without dropping any.

Important: `est`/`actual` are **unit** prices in the entry's canonical `unit` (kg for
weight items), even when the editor displays per 100g. `qty` is also canonical.
`priceUnit` selects the basis: `'kg'`/`'100g'` for weight, `'pc'` for per piece, or
`null` for the native pack/can/loaf unit. The editor and row convert values for the
chosen weight unit and save back canonically; per-piece and per-pack prices are stored
as-is. `units[storeId][key]` remembers the chip choice; `sanitize()` drops unknown
stores/tokens. History and archived items store unit prices; archived `lineTotal` is
for receipts.

## 6. Key logic (already implemented, covered by tests)

- `core.js` is UMD; tests import it with `require`.
- Price parsing accepts `₱45`, `45.50`, `1,200`, `45,50`; blank → null; negatives
  rejected.
- Estimate order:
  1. most recent history point with same item key **and** same store;
  2. otherwise highest of last 3 history points for the item (any store);
  3. otherwise top of the bundled DA/common catalog range;
  4. otherwise null.
- Catalog items carry `source: 'da' | 'common'`, `packSize` on common items, and
  `estimateFor` returns that source type. The UI labels all bundled catalog prices
  **Rough estimate** (`core.catalogSourceLabel()`); suggestion subtitles add pack size
  where present. Same-store history suggestions show **Last paid · date** and rank
  first.
- `entryPrice` = unit price; `entryLinePrice` = unit × qty; totals use line totals.
- `isWeightUnit` / `weightGramsPerUnit` detect `kg`, `g`, and `100g`.
  `convertPriceUnit` and `convertQtyUnit` convert between them (₱110/kg ↔ ₱11/100g;
  1 kg ↔ 10 × 100g) and round to 4/3 decimals. The editor stores canonical per-kg
  values and uses `priceUnit` only for display, so switching units never changes the
  line total. `normalizePriceUnit` maps legacy `'g'` to `'100g'` without converting
  the stored values.
- `unitBasisFor(unit, priceUnit)` maps to `'weight'`, `'pc'`, or `null` (pack/can/etc.)
  for history points. `entryBasisFor(unit, priceUnit)` maps the native pack/can case to
  `'base'` for UI/estimate requests. `estimateFor` accepts
  `unitBasis: 'weight' | 'pc' | 'base'` and filters history and catalog fallbacks by the
  requested basis, so per-kg, per-piece, and per-pack prices never overwrite each other.
  With no unit context it does not filter, which keeps DA-only suggestions working.
  `suggest`/`frequentSuggestions` preview the catalog's natural basis when no hint is
  typed.
- `parseQuickAdd` strips leading counts and unit hints ("5 pcs tomatoes", "3 bananas",
  "4x banana", "2 kg rice", "500g potatoes", "banana pc") and returns
  `{ name, qty, priceUnit, pieceHint, explicitPiece, weightHint }`. Hyphenated names
  such as "3-in-1 coffee" are preserved.
- The editor's unit chip offers each / per kg / per 100g / the native per-pack unit.
  Switching bases clears the price unless a target-basis estimate/saved value exists;
  switching back restores the saved price/qty. History points carry `unitBasis`, and
  Price Trends groups by item + basis. The chosen unit is remembered in
  `state.units[storeId][key]` on add and save; new adds use that memory when the
  quick-add text has no explicit unit hint.
- `mealCostForEntry` honors an explicit `pricedPer: 'piece' | 'pack'`. Per-piece
  means pack price = `unitPrice × piecesPerPack` (eggs: 12 × 12 = ₱144, 12 meals,
  ₱12/meal; vegetables can choose the same). Per-pack means the unit price already is
  the pack price (hotdogs: ₱190 / 11 meals). With no explicit choice, `pc` units
  default to piece and everything else defaults to pack. The editor shows the
  calculated pack price so the math is visible.
- Totals: checked value = `entryLinePrice`; unchecked value = `entryLinePrice`;
  `unpriced` counts entries with no usable price.
- Week starts Monday 00:00 local. `weekSpent` = archived trips ended this week +
  current trip actual. `projected` = weekSpent + current trip estimates.
- Autocomplete: history + both catalogs, ranked by match quality, her-history +20,
  same-store +25, frequency and recency. History outranks a literal catalog alias.
- Checking off copies unit `est` into `actual` if empty. Unchecking copies unit
  `actual` back into `est`, clears `actual`.
- “Just today” sets `estSource.type = 'today'`; “new normal” appends a unit history
  point immediately and sets source to the current store.
- Finish trip appends one unit-price history point per bought priced item, archives
  the trip with budget and line totals, carries unpurchased entries if toggled, resets.
- Store change does not re-price existing entries.
- DA and common data are bundled samples, clearly labeled; never pretend they are live.
- Quantity presets were removed. Quantity uses only the stepper and number box. Piece
  and non-weight quantities stay integer up to 999; weight quantities may be fractional
  (stored as kg) with a canonical cap of 1,000 kg.
- Name hygiene: `core.plainName` strips unit-suffix parentheses (`(per pack)`, `(kg)`,
  …) while keeping descriptive ones (`Bangus (milkfish)`). `core.keyOf`/`singularWord`
  lowercase, strip accents/punctuation/extra spaces, and singularize simple plurals
  with irregular/keep-singular lists. `core.migrateItemData` is the one-time merge used
  by `sanitize()`; it never drops history points and is idempotent.
- `core.suggest`/`frequentSuggestions` carry `packSize`; `core.suggestionMetaText`
  formats “Last paid · date” (same store) or “Rough estimate” plus pack size.
- `core.rowPriceEdit(entry, price, { mode, storeId, now })` defaults to `'today'`
  (sets `est` + `estSource.type='today'`, no history point); `'normal'` sets store
  source and returns a history point unless the entry is checked. Checked entries edit
  `actual`. `core.stepPrice` rounds nudges and floors at 0.
- `core.latestTrip(trips)` picks the newest finished trip (by `endedAt`, or last item);
  `core.buyAgainPlan({ trips, entries })` returns the trip plus distinct planned items
  not already on the list, with last paid unit prices.
- `core.snackWeekTotal({ trips, entries, weekStart })` sums existing-snack-category
  items from archived trips ended this week plus checked current entries (actual ×
  qty), using `itemCategory(...) === 'snacks'`.
- `core.buildBackup(state)` builds `{ app: 'grocery-list', version: 1, exportedAt,
  data }`; `core.parseBackup(text)` accepts the envelope or a raw state object and
  throws `Not a grocery backup` otherwise.

## 7. UI / interaction notes

- Single screen, sticky header, fixed bottom quick-add; Done shopping sits below the
  list as the single primary action.
- Header: store chip (pin icon), weekly budget chip (wallet icon), overflow menu,
  total card. Store and budget are edited only from these chips.
- Total card: actual spent this trip, “+ ₱X” for estimates (or “N unpriced”), week
  spent/budget, left/over, progress bar (green → amber ≥80% → red over).
- Rows: 44px category-icon checkbox (check icon when bought; left icon is an inline
  category SVG or a colored letter circle for unknown items), name + source/age,
  line-total price chip, 44px menu. Meta shows “×3 · ₱190 each pack · …” or
  “×12 · ₱12 each · …”. Autocomplete suggestions show the same left icon.
- Row price editing: tapping the price chip opens an inline strip inside the row
  (`.row-price-edit`: − button, numeric field, + button, and Just today / Save as new
  normal toggle defaulting to Just today). Checked rows hide the mode toggle and edit
  actual. Tapping the price again, Enter, or blur commits; Escape cancels.
- Buy again: `.list-head` sits above a `.buy-again-btn` button under the list header,
  visible whenever the latest finished trip has items (even if the list is empty).
- Quick-add autocomplete preserves source when picking a prefilled suggestion; typing
  a price marks “you typed”. Unit/count hints are parsed before search: “5 pcs
  tomatoes”, “3 bananas”, “4x banana”, “2 kg rice”, “500g potatoes”, “banana pc”.
  Suggestion subtitles show pack size and “Last paid · date” when the selected store
  has history.
- Editor sheet: name; a price row with a visible numeric input and one unit chip
  (each / per kg / per 100g / per pack); ±5/±1 steps; a short **Estimate** note with an
  info tap for the full source text; quantity block (stepper, number box, live line
  total); Just today/New normal; optional meal cost with a One piece/One pack basis and
  calculated pack price; recent prices; delete/save.
- Options menu is now only: Trip history, Export/import backup, How estimates work,
  Appearance, Install (when available), Clear list.
- Appearance sheet: Light (default) / Dark. Theme is stored in settings and applied
  before paint by an inline head script.
- History screen is a full-height overlay: back button, Trips / Price trends tabs.
  Trips show date/time, store, total, budget result, receipt details. Price trends show
  latest price, delta, sparkline, and price points.
- Delete shows an Undo toast (6 s). Backup import asks for confirmation and replaces
  all data. The budget sheet includes one `Snacks this week: ₱X` line (`.snack-total`).
- Icons are static inline SVG from `js/icons.js`; user text is never inserted as HTML.
- PWA install prompt is captured and offered in the menu when available.
- Light is default regardless of OS preference; dark is explicit.

## 8. How to run / test

```powershell
cd "C:\Users\offic\Downloads\GROCERY APP"
python -m http.server 4173
# open http://localhost:4173
```

Phone (same Wi-Fi): `http://<PC-IPv4>:4173`, Chrome → Add to Home screen.

- Tests: `node --test tests/core.test.js` → 44 tests pass; `node --check` passes on
  `js/app.js`, `js/core.js`, `js/common-items.js`, `js/da-prices.js`, `js/icons.js`,
  `sw.js`, and `tests/core.test.js`. Browser storage was cleared at handoff; server
  stopped and test tab closed.

Tests:

```powershell
node --test tests/core.test.js
```

Manual checklist (all passed in the last session):
- [x] Add unpriced item → “no price yet”, total grows with estimates.
- [x] Add “hotdog” → Rough estimate · 500g ₱190.
- [x] Add “rice” → DA “Well-milled rice” suggestion, ₱58 top-of-range.
- [x] Add typed price.
- [x] Quantity stepper + number box; presets removed; live line total under the quantity; trip/week totals scale.
- [x] ±1/±5; just-today vs new-normal history behavior.
- [x] Check off locks unit actual; uncheck restores estimate.
- [x] Autocomplete shows “your price · SM Markets · …” first.
- [x] Store add/switch; existing prices stay.
- [x] Budget presets, remove, over-budget red bar.
- [x] Reorder, delete + Undo.
- [x] Meal cost: eggs 12 each / dozen / 1 per meal = ₱12/meal; hotdogs ₱190 / 22 pcs / 2 per meal = ₱17.27/meal; per-piece/pack selector tested on a kg-unit vegetable.
- [x] Unit chip: per kg ↔ per 100g converts ₱120/kg to ₱12/100g and 1 kg to 10 × 100g; each/per-piece clears the per-kg price; per-pack restores ₱190.
- [x] Per-100g display persists on reload, in trip receipts, and when copying a past trip.
- [x] Native pack/can option: hotdog opens at ₱190 per pack; switching to each/per kg/per 100g clears or uses history; switching back restores ₱190. A plain “hotdog” add stays a pack entry (₱190), not the pc entry (₱9).
- [x] Suggestions preview the catalog basis: plain “hotdog” → ₱190, “hotdog pc” → ₱9; plain “tomatoes” → per kg, “tomatoes pc” → per pc.
- [x] Per-store unit memory: Carrots at SM saves per kg, at Palengke saves per 100g; deleting and re-adding at each store restores that store's unit.
- [x] Estimate info: short “Estimate ⓘ” row expands the full source/age text.
- [x] Quick-add hints: “5 pcs tomatoes” (qty 5, pc), “2 kg sugar” (qty 2, DA ₱90/kg), “banana pc”, “500g Potatoes” (0.5 kg, ₱12/100g = ₱60). Hyphenated names like “3-in-1 coffee” stay intact.
- [x] Finish trip; history/trip archive; fresh list; units count.
- [x] History Trips: budget vs spent, receipt with qty × unit.
- [x] History Price trends: latest, delta, sparkline, points.
- [x] Done shopping: no bought items + Start a new list clears the list (keep toggle defaults off); bought + unbought saves trip and carries the unbought item (keep toggle defaults on).
- [x] Export backup; import backup with confirmation; restore original.
- [x] Backup round trip 2026-12-18: export → clear site data (storage/caches/SW) → reload fresh → import restores items, prices, stores, units, budget, history, trips.
- [x] Buy again copies last trip’s items at last paid prices, skips existing items, no confirmation.
- [x] Inline row price edit: tap price, type/±, Enter/blur/tap commits as Just today; Save as new normal creates one history point; checked rows edit actual.
- [x] Name hygiene: plain display names, plural/case/space-insensitive keys, `HOTDOGS (per pack)` merges with an existing Hotdogs row.
- [x] Suggestions: pack size in subtitle, same-store “Last paid · date” ranked first.
- [x] Budget sheet shows `Snacks this week: ₱X` from this week’s snacks.
- [x] Light default, dark toggle, theme-color meta.
- [x] Reload persistence.
- [x] Offline reload with the HTTP server stopped (v26 cache with 13 shell assets verified).
- [x] 360×640 and 320×568: price input + unit chip on one row; no horizontal scroll; 44px targets.

## 9. Known limitations / not done yet

- No receipt photo/OCR, backend, spreadsheet import, daily allowance smoothing, a
  separate snack budget/screen, cheaper swaps, or AI meal help (Phases 2–4).
- No automatic cloud backup; export/import is manual JSON.
- DA and common prices are approximate bundled samples, not live or store-specific.
- Single-device only. No accounts or sync.
- PWA install/offline requires serving over http(s); `file://` works but is not
  installable.
- History is capped at 52 trips and 600 price points.
- `sw.js` (`grocery-v26`) uses stale-while-revalidate with synchronous `event.waitUntil`, so after a file change the first reload may show the cached shell while updating in the background, and the second reload shows the new one. Bump `CACHE_VERSION` when shipping.
- If you clear caches while a tab is still controlled by an old service worker, the worker can keep serving from its in-memory registration; close the tab and reopen it (or unregister, close, reopen) to see a clean install with all 13 shell assets cached.

## 10. Next step if resuming

1. Use this PWA for a real shopping trip and fix friction before adding more features.
2. Then decide: port Phase 1.5 to native Kotlin/Compose/Room, or continue PWA Phase 2.
3. Phase 2 (receipts/backend) needs decisions: LLM provider, hosting, image upload,
   mandatory confirm screen. API key stays server-side.
4. Candidate small improvements: split `js/app.js` into smaller modules and add DOM/storage integration tests.
5. Update this file and `README.md` when a milestone is reached.

## 11. Gotchas for the next AI

- Never insert user item names with `innerHTML`; the app builds DOM/textContent.
  `innerHTML` is only used for static icon/SVG strings and numeric sparklines.
- Keep money math in numbers; round only for display via `formatPeso`.
- Keep `est`/`actual` as **unit** prices. Multiply by `qty` only through
  `entryLinePrice`/totals. Saving a line total into history is a bug.
- `entry.unit` is the default price basis, but `entry.pack.pricedPer` can override it
  to `'piece'` or `'pack'`. The meal-cost section exposes this as One piece/One pack.
  For per-piece pricing the pack price is `unitPrice × piecesPerPack`; for per-pack
  the unit price already is the pack price. Do not pass the unit price directly as
  the pack price when the user chose per-piece.
- Price basis is three-valued: `'weight'` (kg/100g), `'pc'`, and `'base'` (native
  pack/can/loaf). `entry.unit` alone is not enough because a kg item can be priced per
  piece. Use `entryBasisFor(entry.unit, entry.priceUnit)` for UI/estimate requests and
  `core.unitBasisFor`/`historyPointBasis` for stored history. `estimateFor` accepts
  `unitBasis: 'weight' | 'pc' | 'base'`; never pass a pack price as a per-piece or
  per-weight estimate. When switching bases, restore the saved target-basis price or a
  target-basis estimate; do not carry the old basis's number over.
- The unit chip uses `priceUnit` tokens `'kg' | '100g' | 'pc' | null` (null = native
  pack/can). `state.units[storeId][key]` stores `'kg' | '100g' | 'pc' | 'pack'`. Use
  `normalizePriceUnit` (legacy `'g'` -> `'100g'`), `unitTokenFor`, and
  `priceUnitForToken`. The remembered unit is applied to new adds and updated on save;
  existing entries keep their own `priceUnit` to avoid reinterpreting a stored price.
- Per-100g support is canonical per kg: `weightGramsPerUnit('100g') = 100`, so
  ₱110/kg ↔ ₱11/100g and 1 kg ↔ 10 × 100g. Never store a per-100g price as if it
  were per kg.
- Do not add a setup wizard or required fields beyond item name.
- Use the app’s sheets/toasts, not `alert()`/`confirm()`.
- Bump `CACHE_VERSION` in `sw.js` after changing shell files; otherwise installed
  phones can keep old files until the SW updates.
- The `h()` helper treats `on*` props as event listeners and sets `value`/`checked`/
  `disabled` as properties.
- `openSheet()` replaces content without losing the original focus target; keep that
  behavior when adding sheets.
- The theme is set by `data-theme` on `<html>` plus an inline pre-paint script. Do not
  reintroduce `prefers-color-scheme` for the main palette; dark is an explicit setting.
- `core.itemCategory(name)` owns the category keyword rules (feature order matters:
  canned goods, condiments, hotdog, fish, meat, noodles, bread, vegetables, snacks,
  drinks, fruit, dairy, rice, eggs, household; household is checked first). It
  deliberately distinguishes “eggs” from “eggplant” and keeps “Spaghetti sauce”,
  “Fish sauce”, and “Peanut butter” in condiments. Unknown items use the colored letter
  circle fallback in `itemIcon()`; icons come only from static inline SVG paths in
  `js/icons.js`.
- DA/common matching is exact on normalized name/aliases (plus autocomplete prefix
  search). Add aliases rather than fuzzy-matching prices.
- Names displayed are `plainName`; item matching keys are `keyOf` (singularized). Use
  `keyOf` for list/duplicate/history checks, not raw `norm`, so plurals and spacing
  variants resolve to one item. Run the one-time `migrateItemData` only when
  `state.migrations.nameMerge` is falsy, and keep every history point when merging.
- Row price edits default to `'today'`; never persist a normal price/history point
  without an explicit Save as new normal choice. Checked entries edit `actual`, not
  `est`, and return no history point.
- Buy again must stay silent/one-tap: copy latest trip items using last paid unit
  prices, skip keys already on the list, and never prompt for confirmation.
- Catalog labels are uniformly “Rough estimate” via `catalogSourceLabel()`; do not
  reintroduce “Typical price · NCR” or “DA estimate · NCR”. Suggestions show pack size
  when available.
- There is one baseline commit (`e0f9cc1`, `Phase 1.5 PWA`); all recent work is uncommitted.
  Check `git diff`/`git status` before committing.
