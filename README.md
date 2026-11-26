# Grocery List — Phase 1.5 PWA

A fast, offline grocery list with a running total, weekly budget, quantities/packs,
trip history, and price trends. Built as a phone-friendly web app (PWA) from
`grocery-app-architecture.md`, so it can be tested on real shopping trips before the
native Android version is written.

No account, no backend, no network requests. Data stays in the browser on the phone.

## Run it

From this folder:

```powershell
python -m http.server 4173
```

Then open <http://localhost:4173>.

To use it on a phone (same Wi-Fi as the PC):

1. Run the server on the PC (it listens on all interfaces by default).
2. Find the PC's IPv4 address with `ipconfig`.
3. On the phone, open `http://<PC-IP>:4173` in Chrome.
4. Chrome menu → **Add to Home screen** / **Install app**.

A service worker needs `http://` or `https://`; opening `index.html` as a file still
works but cannot install or cache offline.

## What is in Phase 1.5

- Spreadsheet-feel list: type a name, optionally a price, press add. The add row is
  always at the bottom.
- **Quantities and packs**: open an item for a −/+ stepper, custom quantity, and quick
  presets. Eggs get 6, a dozen, and a 30-piece tray; bread gets 5/10/20; other items
  get sensible multiples. The line total and trip total scale automatically. Price
  history stores the unit price, never the line total.
- **A bigger everyday catalog**: 32 DA raw goods plus 64 packaged/student/toiletry
  staples (hotdogs, canned goods, noodles, bread, coffee, frozen food, soap,
  toothpaste, detergent, and more). Common items are labeled “Typical price · NCR”.
- Autocomplete ranks her own price history first, then the catalogs, and shows frequent
  history items when focusing an empty add box. Adding an unbought item that is already
  on the list increments its quantity instead of creating a duplicate.
- Store picker with add, rename, and delete store. New items estimate from the selected
  store’s prices.
- Max/safe estimates, freshest source first:
  1. her most recent price for the item at this store;
  2. otherwise the highest of her last 3 prices for the item;
  3. otherwise the top of the bundled DA NCR range for raw goods;
  4. otherwise a typical NCR supermarket price for packaged staples;
  5. otherwise blank, with “unpriced” shown.
- Every price shows its source and age (for example “your price · SM Markets · 3 days
  ago”, “DA estimate · NCR”, or “Typical price · NCR”). Prices 30+ days old are marked
  visually as stale.
- Price editor with −5 / −1 / +1 / +5 and tap-to-type. Changing an unchecked price
  offers **Just today** or **Save as new normal**.
- Check items off to lock the actual unit price. Unchecking turns it back into the
  estimate. A **Move bought down** toggle lets you keep remaining items at the top.
- Running totals: spent this trip, “up to ₱X more”, and the week against the weekly
  budget with a progress bar. Over-budget is stated plainly, without scolding.
- Optional meal cost: choose whether the price is for **one piece** or **one pack**,
  then enter pieces per pack and pieces per meal. This works for any item: eggs,
  pandesal, vegetables sold by piece, or pack-priced hotdogs. Per-piece pricing
  calculates pack price = price × pieces per pack; per-pack pricing uses the price
  as-is. The result shows the calculated pack price, meals per pack, and cost per
  meal, and pack settings are remembered by item across trips.
- **Trip history screen**: finished trips by date and store, total vs. the budget that
  was set at the time, an itemized receipt with quantities and line totals, and a
  **Copy items to current list** action to quickly restock from a past trip.
- **Price trends screen**: every remembered item with its latest price, change from
  the previous price, a small trend line, and the full price-point list by store/date
  with one-tap removal (with Undo) for erroneous price points.
- **Backup**: export/share a plain JSON file and import it later. Import asks for
  confirmation and replaces all app data.
- **Light mode is the default** for bright stores and palengke glare. Dark mode is an
  optional Appearance setting.
- Clean line icons for store, budget, item categories, checkmarks, menu actions, and
  history.
- Delete with Undo, move up/down, clear list.
- “Done shopping” is the single primary action below the list. It saves bought prices,
  archives the trip, and starts a fresh list; unbought items can carry over.
- Fully offline after first load. Large touch targets, safe-area support.

## What is deliberately not here yet

Phase 2–4 from the architecture doc: receipt photos/OCR, backend, spreadsheet import,
daily allowance smoothing, snacks, cheaper swaps, and AI meal suggestions. The native
Kotlin/Compose/Room app has not been started. Backups are manual; there is no automatic
cloud sync.

## Updating the catalogs

- `js/da-prices.js` — 32 raw goods with low/high NCR ranges, labeled DA.
- `js/common-items.js` — 64 packaged/student/toiletry staples, labeled Typical price.
- Both are **hand-maintained sample data, not live feeds**.

To update:

1. Edit the ranges in `js/da-prices.js` or `js/common-items.js`.
2. Bump `CACHE_VERSION` in `sw.js` (for example `grocery-v11` → `grocery-v12`).
3. Reload the app twice so the new service worker and cache take over.

DA only covers NCR raw goods: no brands, no packaged goods, no store-specific prices.
The common catalog is deliberately generic and brand-free.

## Tests

Pure logic lives in `js/core.js` and is covered by Node tests:

```powershell
node --test tests/core.test.js
```

They cover price parsing/formatting, week boundaries, staleness checks, estimate
selection (including the common catalog), quantity line totals, totals, history
capping, autocomplete and frequent-item ranking, and per-piece/per-pack cost per meal
for any item (eggs at 12 each / dozen / 1 per meal = ₱12 per meal; hotdog packs stay
at the pack price; vegetables can choose either basis).

## Files

```
index.html                 app shell, header, list, quick add, history screen
css/styles.css             mobile-first styles, light/dark, icons, history
js/core.js                 pure logic (also used by the tests)
js/da-prices.js            32 DA raw-goods sample ranges
js/common-items.js         64 common packaged/student/toiletry estimates
js/icons.js                inline SVG icon set
js/app.js                  state, rendering, sheets, history, backup, events
sw.js                      offline app shell (bump CACHE_VERSION on changes)
manifest.webmanifest       PWA metadata
icons/                     generated app icons
tests/core.test.js         23 logic tests
tools/make_icons.py        regenerates the PNG icons
PROGRESS.md                handoff notes and build status
```

## Data

Everything is stored under the `grocery.v1` localStorage key: settings (including
theme and bought-sort preference), stores, saved pack/meal-cost defaults per item,
price history (capped at 600 points), archived trips (last 52), and the current list
with quantities. The app never sends this anywhere. Use **Export / import backup**
before clearing browser data or moving phones.
