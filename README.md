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
- **Quantity**: open an item for a −/+ stepper and a number box. The live line total
  sits under the quantity and the trip total scales automatically. Price history stores
  the unit price, never the line total.
- **Type-ahead hints**: quick-add understands counts and units — “5 pcs tomatoes”,
  “3 bananas”, “4x banana”, “2 kg rice”, “500g potatoes”, “banana pc”. Hyphenated
  product names such as “3-in-1 coffee” are left intact. Suggestions are filtered by
  the hinted unit; a “500g” hint previews the price per 100g.
- **One unit chip, remembered per store**: the price row has a visible numeric price
  field and a tappable unit chip (**each**, **per kg**, **per 100g**, or the item's
  **per pack/can** unit). Switching per kg ↔ per 100g converts price and quantity
  together (₱110/kg becomes ₱11/100g, and 1 kg becomes 10 × 100g). The chip remembers
  the chosen unit for that item at that store. Switching a ₱190 pack to each or per kg
  clears the field instead of reinterpreting it; switching back restores the pack
  price. Per-kg, per-100g, per-piece, and per-pack prices are stored separately.
- **A bigger everyday catalog**: 32 DA raw goods plus 64 packaged/student/toiletry
  staples (hotdogs, canned goods, noodles, bread, coffee, frozen food, soap,
  toothpaste, detergent, and more). Every bundled catalog price is labeled
  **Rough estimate**, and packaged items show their pack size (for example `500g`) in
  suggestion subtitles.
- **Plain, forgiving item names**: names are stored without unit suffixes such as
  `(per pack)` or `(kg)`. Matching ignores case, extra spaces, and simple plurals, so
  `Hotdog`, `hotdogs`, and `HOTDOG ` share one item, one price history, and one saved
  unit/pack. A one-time migration merges existing duplicates without dropping any
  price-history points.
- Autocomplete ranks her own price history first, then the catalogs, and shows frequent
  history items when focusing an empty add box. Same-store suggestions show
  **Last paid · date** and rank first; adding an unbought item that is already
  on the list increments its quantity instead of creating a duplicate.
- Store picker with add, rename, and delete store. New items estimate from the selected
  store’s prices.
- Max/safe estimates, freshest source first:
  1. her most recent price for the item at this store;
  2. otherwise the highest of her last 3 prices for the item;
  3. otherwise the top of the bundled rough range for raw goods;
  4. otherwise a rough bundled estimate for packaged staples;
  5. otherwise blank, with “unpriced” shown.
  Lookups stay within the chosen basis (per kg, per 100g, per piece, or per pack), so a
  per-piece price is never reused as a per-kg or per-pack estimate.
- Every price has a short **Estimate** note with an info tap. The full source and age
  (for example “your price · SM Markets · 3 days ago”, or the bundled
  **Rough estimate** note) are one tap away. Prices 30+ days old are marked visually as
  stale.
- Price editor with a visible numeric field, −5 / −1 / +1 / +5, and tap-to-type.
  Changing an unchecked price offers **Just today** or **Save as new normal**.
- **Row-level price editing**: tap the price on a list row to edit it inline without
  opening the edit sheet. Small −/+ buttons or typing commit in one action as
  **Just today** by default; **Save as new normal** is an explicit opt-in. Checked
  items update their actual price.
- Check items off to lock the actual unit price. Unchecking turns it back into the
  estimate. A **Move bought down** toggle lets you keep remaining items at the top.
- Running totals: spent this trip, “up to ₱X more”, and the week against the weekly
  budget with a progress bar. Over-budget is stated plainly, without scolding. The
  budget sheet also shows one line, **Snacks this week: ₱X**, using the existing snack
  category (no separate snack budget or screen).
- **Buy again**: when a finished trip exists, the list screen shows a one-tap
  **Buy again** button that copies items from the most recent trip using the last paid
  prices and skips items already on the list (no confirmation or setup).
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
  with one-tap removal (with Undo) for erroneous price points. Items priced by weight,
  piece, or native pack show separate trend cards (for example “Tomatoes · per pc”).
- **Backup**: export/share a plain JSON file and import it later. Import asks for
  confirmation and replaces all app data; the export → clear site data → import round
  trip restores items, prices, stores, units, budget, and trip history.
- **Light mode is the default** for bright stores and palengke glare. Dark mode is an
  optional Appearance setting.
- Inline category icons and PWA icons (no network requests, no per-item images).
  Every list row and autocomplete suggestion shows a simple SVG icon for its keyword
  category (eggs, meat, hotdog and processed meat, fish, rice, noodles, canned goods,
  vegetables, fruit, dairy, bread, snacks, drinks, condiments, or household). Unknown
  items fall back to a colored letter circle. The manifest ships 192, 512, and
  maskable 512 icons plus the app theme color.
- Delete with Undo, move up/down, clear list.
- “Done shopping” is the single primary action below the list. It saves bought prices,
  archives the trip, and starts a fresh list; unbought items can carry over.
- Fully offline after first load. Large touch targets, safe-area support.

## What is deliberately not here yet

Phase 2–4 from the architecture doc: receipt photos/OCR, backend, spreadsheet import,
daily allowance smoothing, a separate snack budget or snack screen, cheaper swaps, and AI meal suggestions. The native
Kotlin/Compose/Room app has not been started. Backups are manual; there is no automatic
cloud sync.

## Updating the catalogs

- `js/da-prices.js` — 32 raw goods with low/high NCR ranges, labeled Rough estimate.
- `js/common-items.js` — 64 packaged/student/toiletry staples with pack sizes, labeled Rough estimate.
- Both are **hand-maintained sample data, not live feeds**.

To update:

1. Edit the ranges in `js/da-prices.js` or `js/common-items.js`.
2. Bump `CACHE_VERSION` in `sw.js` (for example `grocery-v25` → `grocery-v26`).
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
capping, autocomplete and frequent-item ranking, kg/per-100g price and quantity
conversion, unit-hint parsing, per-piece vs per-kg vs per-pack history isolation,
per-piece/per-pack cost per meal for any item (eggs at 12 each / dozen / 1 per meal =
₱12 per meal; hotdog packs stay at the pack price; vegetables can choose either
basis), keyword item-category mapping with colored-letter fallbacks, Rough estimate
labels and pack-size subtitles, last-paid suggestion ranking, plural/case/space
name matching, one-time duplicate migration, Buy again plans, row price edits,
snacks-this-week totals, and backup payload round trips (44 tests).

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
tests/core.test.js         44 logic tests
tools/make_icons.py        regenerates the PNG icons
PROGRESS.md                handoff notes and build status
```

## Data

Everything is stored under the `grocery.v1` localStorage key: settings (including
theme and bought-sort preference), stores, saved pack/meal-cost defaults per item,
the chosen price unit per item per store, price history (capped at 600 points, tagged
by weight vs per-piece vs native pack basis), archived trips (last 52), and the
current list with quantities and each item's unit choice (each, per kg, per 100g, or
per pack). The app never sends this anywhere. Use **Export / import backup** before
clearing browser data or moving phones.
