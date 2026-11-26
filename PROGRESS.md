# Progress log — Grocery Budget App

Last updated: 2026-11-27 (Phase 1.5 polish & improvements)

This file is the handoff note. If the current AI runs out of context/limits, read this
first, then `grocery-app-architecture.md` and `README.md`. Keep this file updated.

---

## 1. Current status

**Phase 1.5 PWA is complete, enhanced, and ready for a real shopping trip.**

The user chose a Web/PWA prototype before native Android. The app is a static,
offline-first single-page app in this folder. It has no backend and no network calls.
The native Kotlin/Compose/Room app has **not** been started.

Phase 1.5 added:
- Quantity/pack multipliers with a stepper and presets (eggs: 6 / dozen / tray 30).
- An expanded common-items catalog: 64 packaged/student/toiletry estimates, on top of
  32 DA raw goods.
- Light mode as the default, dark mode as an optional Appearance setting.
- De-duplicated Options menu (Done shopping, store, and budget no longer repeat there).
- Inline SVG icons for store, budget, item categories, checkmarks, menu actions, history.
- Trip History screen with receipts, budget comparison, and per-item price trends.
- JSON export/import backup.

Phase 1.5 polish & bug fixes (2026-11-27):
- **Visibly stale prices (`isStale`)**: prices 30+ days old are flagged in `core.js`
  and styled in amber/dashed chips in rows, autocomplete, and editor source notes.
- **Persistent meal-cost (`pack`) defaults**: `state.packs[key]` remembers
  `piecesPerPack`, `piecesPerMeal`, and `pricedPer` across trips and when copying
  items from past receipts.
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
- **Service worker & mobile accessibility**: `sw.js` bumped to `grocery-v12` and
  wraps background network revalidation in `event.waitUntil(...)` synchronously;
  Android back button (`popstate`) closes active sheets/History, `#sheet` traps `Tab`
  focus and uses dynamic `aria-labelledby`, and `#app` sets `aria-hidden` when covered.

What was verified (2026-11-27):
- 23/23 pure-logic tests pass (`node --test tests/core.test.js`).
- `node --check` passes on `js/core.js`, `js/app.js`, `js/da-prices.js`,
  `js/common-items.js`, `js/icons.js`, and `sw.js`.
- Fixed the unit-aware meal cost: 12 eggs at ₱12 each, 12 per pack, 1 per meal now
  shows Pack ₱144 · 12 meals · ₱12/meal (previously ₱1/meal). Pack-priced hotdogs
  still use ₱190 as the pack price (11 meals, ₱17.27/meal).
- Meal cost is generic, not egg-specific: the optional section now has a
  **One piece / One pack** price-basis choice. Vegetables, pandesal, eggs, hotdogs,
  or any other item can use either basis; an explicit choice is stored with the item.
- Catalog autocomplete on a fresh-ish list (“hotdog” → Typical price · NCR ₱190).
- Quantity presets and line totals (3 × ₱190 = ₱570; eggs presets ×1/×6/Dozen/Tray 30).
- Check-off and finish trip preserve unit price in history and line total in receipts.
- History Trips tab: 3 items · 5 units, budget ₱2,000, ₱1,359 under; receipt rows show
  “3 × ₱190 each” and ₱570.
- History Price trends tab: sparklines, latest price, deltas, store/date points.
- Export produced a valid JSON payload; import replaced state (budget 1,234, Test
  Store, dark theme, qty 4 = ₱40) and was then restored from the original backup.
- Light default and dark toggle (data-theme + theme-color meta).
- No console errors. No horizontal overflow at 360×640 or 320×568.
- Service worker v11 caches 13 shell assets and controls the page.

Browser test data currently in the in-app browser localStorage: 1 list item
(Hotdogs (per pack), qty 3), 2 archived trips (₱71 and ₱641), 7 price points, SM store,
₱2,000 weekly budget, light theme. This is browser-only, not in the repo.

## 2. Decisions made by the user (do not re-ask)

| Question | Answer |
|---|---|
| Build target | Web/PWA prototype first (native Android later) |
| Stores to seed | SM Markets / Savemore only (user can add more in-app) |
| Budget period for Phase 1 | Weekly |
| Household size | Just her (servings default to 1 later) |

Phase 1.5 requests from the user:
- Quantity stepper + pack presets, scaling estimates automatically.
- Expand everyday/student catalog beyond DA raw goods.
- Remove duplicate controls, default to high-contrast light mode, add icons.
- Add Trip & Price History view.
- Add Export/Import backup (listed in the requested secondary menu).
- Keep Done shopping as the single primary action below the list.

## 3. Environment facts

- Working dir: `C:\Users\offic\Downloads\GROCERY APP`
- Not a git repo. No Android SDK, Gradle or adb; native app cannot be built here.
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
js/da-prices.js            32 DA raw-goods sample ranges
js/common-items.js         64 common packaged/student/toiletry estimates
js/icons.js                inline SVG icon set (window.iconSvg)
js/app.js                  state, localStorage, rendering, sheets, history, backup
sw.js                      offline app shell; CACHE_VERSION = 'grocery-v12'
manifest.webmanifest       PWA metadata, light theme colors
icons/icon-192.png         generated
icons/icon-512.png         generated
icons/icon-maskable-512.png generated
icons/favicon.svg
tests/core.test.js         23 node:test cases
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
    { id, name, key, storeId, price, source: 'manual', at }
  ],
  trips: [     // archived finished trips, newest first, max 52
    {
      id, storeId, startedAt, endedAt,
      actualTotal,              // sum of line totals
      budget,                   // weekly budget at trip time (0 if none)
      boughtCount, totalCount,
      items: [{ name, price, qty, lineTotal }]
    }
  ],
  packs: {     // remembered meal-cost config per normalized item key
    [key]: { piecesPerPack, piecesPerMeal, pricedPer: 'piece' | 'pack' | null }
  },
  list: {
    id, storeId, createdAt,
    entries: [{
      id, name, key, qty,        // qty >= 1, integer
      unit,                      // 'pc' | 'pack' | 'can' | 'kg' | ... inferred from the catalog
      est, estSource,            // unit price + {type:'store'|'high'|'da'|'common'|'typed'|'today', at, ...}
      actual,                    // unit actual price when checked
      checked,
      pack                       // null or { piecesPerPack, piecesPerMeal, pricedPer: 'piece'|'pack'|null }
    }]
  }
}
```

History is capped at 600 points. All writes autosave. `sanitize()` on load repairs
missing/invalid fields, defaults theme to light, and preserves qty.

Important: `est`/`actual` are **unit** prices. `qty` multiplies at display/line-total
time. History and archived items store unit prices; archived `lineTotal` is for receipts.

## 6. Key logic (already implemented, covered by tests)

- `core.js` is UMD; tests import it with `require`.
- Price parsing accepts `₱45`, `45.50`, `1,200`, `45,50`; blank → null; negatives
  rejected.
- Estimate order:
  1. most recent history point with same item key **and** same store;
  2. otherwise highest of last 3 history points for the item (any store);
  3. otherwise top of the bundled DA/common catalog range;
  4. otherwise null.
- Catalog items carry `source: 'da' | 'common'`; `estimateFor` returns that as the
  source type, and the UI labels it “DA estimate · NCR” or “Typical price · NCR”.
- `entryPrice` = unit price; `entryLinePrice` = unit × qty; totals use line totals.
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
- Quantity presets: eggs `[1,6,12,30]` (labels Dozen 12/Tray 30), pandesal `[1,5,10,20]`,
  cans/noodles/coffee/sachets `[1,3,6,12]`, meat packs `[1,2,3,6]`, default `[1,2,3,6]`.
  Users can always type any integer quantity up to 999.

## 7. UI / interaction notes

- Single screen, sticky header, fixed bottom quick-add; Done shopping sits below the
  list as the single primary action.
- Header: store chip (pin icon), weekly budget chip (wallet icon), overflow menu,
  total card. Store and budget are edited only from these chips.
- Total card: actual spent this trip, “+ ₱X” for estimates (or “N unpriced”), week
  spent/budget, left/over, progress bar (green → amber ≥80% → red over).
- Rows: 44px category-icon checkbox (check icon when bought), name + source/age,
  line-total price chip, 44px menu. Meta shows “×3 · ₱190 each pack · …” or
  “×12 · ₱12 each · …”.
- Quick-add autocomplete preserves source when picking a prefilled suggestion; typing
  a price marks “you typed”.
- Editor sheet: name, unit-aware price label (“Price each” / “Price per pack”), ±1/±5,
  source note, quantity block (stepper, input, presets, line total), Just today/New
  normal, optional meal cost with a One piece/One pack basis and calculated pack
  price, recent prices, delete/save.
- Options menu is now only: Trip history, Export/import backup, How estimates work,
  Appearance, Install (when available), Clear list.
- Appearance sheet: Light (default) / Dark. Theme is stored in settings and applied
  before paint by an inline head script.
- History screen is a full-height overlay: back button, Trips / Price trends tabs.
  Trips show date/time, store, total, budget result, receipt details. Price trends show
  latest price, delta, sparkline, and price points.
- Delete shows an Undo toast (6 s). Backup import asks for confirmation and replaces
  all data.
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

Tests:

```powershell
node --test tests/core.test.js
```

Manual checklist (all passed in the last session):
- [x] Add unpriced item → “no price yet”, total grows with estimates.
- [x] Add “hotdog” → Typical price · NCR ₱190.
- [x] Add “rice” → DA “Well-milled rice” suggestion, ₱58 top-of-range.
- [x] Add typed price.
- [x] Quantity presets/stepper; line total; trip/week totals scale.
- [x] Eggs presets ×1 / ×6 / Dozen 12 / Tray 30.
- [x] ±1/±5; just-today vs new-normal history behavior.
- [x] Check off locks unit actual; uncheck restores estimate.
- [x] Autocomplete shows “your price · SM Markets · …” first.
- [x] Store add/switch; existing prices stay.
- [x] Budget presets, remove, over-budget red bar.
- [x] Reorder, delete + Undo.
- [x] Meal cost: eggs 12 each / dozen / 1 per meal = ₱12/meal; hotdogs ₱190 / 22 pcs / 2 per meal = ₱17.27/meal; per-piece/pack selector tested on a kg-unit vegetable.
- [x] Finish trip; history/trip archive; fresh list; units count.
- [x] History Trips: budget vs spent, receipt with qty × unit.
- [x] History Price trends: latest, delta, sparkline, points.
- [x] Export backup; import backup with confirmation; restore original.
- [x] Light default, dark toggle, theme-color meta.
- [x] Reload persistence.
- [x] Offline reload with the HTTP server stopped (v11 cache verified).
- [x] 360×640 and 320×568: no horizontal scroll; 44px targets.

## 9. Known limitations / not done yet

- No receipt photo/OCR, backend, spreadsheet import, daily allowance smoothing, snack
  budget, cheaper swaps, or AI meal help (Phases 2–4).
- No automatic cloud backup; export/import is manual JSON.
- DA and common prices are approximate bundled samples, not live or store-specific.
- Single-device only. No accounts or sync.
- PWA install/offline requires serving over http(s); `file://` works but is not
  installable.
- History is capped at 52 trips and 600 price points.
- `sw.js` (`grocery-v12`) uses stale-while-revalidate with synchronous `event.waitUntil`, so after a file change the first reload may show the cached shell while updating in the background, and the second reload shows the new one. Bump `CACHE_VERSION` when shipping.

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
- The category icon regex deliberately distinguishes “eggs” from “eggplant”
  (`(^| )eggs?( |$)`).
- DA/common matching is exact on normalized name/aliases (plus autocomplete prefix
  search). Add aliases rather than fuzzy-matching prices.
- No git history exists. Do not assume commits.
