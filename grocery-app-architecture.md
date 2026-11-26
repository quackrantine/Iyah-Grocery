# Grocery Budget App: Architecture and Requirements

Hand this whole file to the AI that will build the app. It covers what to build, why, and in what order. Anything under "Open questions" is not decided yet, so ask the developer before assuming.

## 1. Summary

An Android app for one main user (the developer's girlfriend, based in Metro Manila). She goes grocery shopping with a list, changes it on the fly, and currently tracks it in an unformatted spreadsheet. The app replaces the spreadsheet with a fast list that keeps a running total, remembers prices from her real shopping trips, and later helps with meal ideas and budget stretching.

The developer lives in Occidental Mindoro and cannot supply Manila prices, so the app must never depend on the developer for price data. Her own receipts are the long-term data source.

## 2. The user's problems

- She does not know what to cook.
- She overspends.
- She snacks and the spending adds up.
- She does not like buying in bulk and does not care about price per kg or price to quantity ratios. She cares about what a meal costs her and what she takes home.

## 3. Design rule (most important)

**Friction kills this app.** If any feature makes the app feel like more work than her spreadsheet, she will quit. Every feature must pass this test.

Consequences:

- The first screen is the list, ready to type, with the total already visible. No onboarding forms, no setup wizard, no required fields beyond item name.
- Smart features appear gradually after use. They never block the list screen.
- Receipt photo, meal ideas, snack tracking, and cost per meal are all optional and skippable.
- One-handed use in a store matters more than any feature. Large touch targets.
- Never nag with notifications.

## 4. Core concepts

### 4.1 Max estimate pricing
Estimates always lean high so she is never short at the counter. Any adjustment can only improve the total, which feels like winning. Estimate sources, freshest first:

1. Her own receipt price for that item at that store.
2. The highest of her last few real prices for that item.
3. The top of the DA price range for raw items (DA only covers NCR raw goods).
4. Blank. The total shows "some items unpriced."

Every price displays its source and age, for example "receipt, 3 days ago" or "DA estimate." Stale data must be visibly stale.

### 4.2 In-store adjustment
Each list item has + and - buttons (small steps like 1 and 5 pesos) and tap to type an exact value. Changing a price asks "just today, or new normal?" so a sale price does not ruin future estimates. Checking an item off locks in its actual price.

Top of screen shows a running total split into actual and estimated, against budget. Example: "spent 340, up to 220 more, budget 700." If under budget, show how much room is left without guilt language.

### 4.3 Cost per meal
For packaged goods the user optionally enters: pack price, pieces or servings per pack, pieces used per meal.

- meals per pack = pieces per pack / pieces per meal
- cost per meal = pack price / meals per pack

Example: hotdog pack at 186 pesos, 22 pcs, 2 pcs per meal gives 11 meals and about 16.9 pesos per meal.

This is optional per item. It only displays once she has entered pack info. Meal combos add item costs together (hotdog + rice + egg = full meal cost). Pack life warning is a later idea: fresh items that spoil before the pack is used raise the real cost.

### 4.4 Store-aware lists
She picks a store when starting a list (for example Puregold, SM, a local palengke). The dropdown shows only items she has bought at that store, with her last price there. Brands and pack sizes come from her own history.

## 5. Features by priority

### Phase 1: List and total (build this first, test with a real shopping trip)
- Spreadsheet-feel list: type name, type price, done. Quick add row always open at the bottom.
- Add, delete, reorder, edit mid-shop.
- Plus/minus price buttons and tap to type.
- Running total with budget and remaining amount.
- Autocomplete from her history as she types. Her own history ranks first.
- Store picker.
- Check-off with actual price.
- Fully offline.
- DA estimate prefill for roughly 30 raw items using a hardcoded bundled file, updated by hand occasionally.

### Phase 2: Memory and receipts
- "Done shopping" button asks for a receipt photo (skippable, never forced).
- Backend reads the receipt: store, items, prices, brands, sizes.
- Confirm screen: she must see and approve every AI-read price before it is saved. Never save without confirmation.
- If she skips the photo, ask "did prices change?" with plus/minus only on items that differ.
- Brand and pack size dropdown built from receipts.
- Price history per item per store.
- Import of her old spreadsheet (paste or upload, AI cleans it into items and prices).

### Phase 3: Budget and snacks
- Daily or weekly allowance instead of only a monthly number. Overspending one day spreads the difference over the rest of the week without scolding.
- Separate snack budget with a weekly running snack total.
- Cheaper swap suggestions for cravings.
- Cost per meal and meal combos.

### Phase 4: AI meal help
In its own tab, never blocking the list.
- "What do you feel like?" picker (sabaw, maanghang, matamis, quick) returns about 3 meals with estimated costs.
- "What's in my kitchen" input suggests meals from what she already has.
- "Surprise me" with a budget cap.
- Chat style help such as "I have 200 pesos left until Friday, what do I eat?"
- Uses only items and prices the app already knows where possible.
- Respect a "foods I won't eat" list.

### Later ideas (not committed)
- Price drop alerts for items she buys often.
- Swap suggestions when an item is up this week.
- Compare two brands per meal.
- Fridge photo to recipe ideas.
- Barcode scanning (Open Food Facts coverage of Filipino products is unverified, test before relying on it).

## 6. Data sources and decisions

- **DA Bantay Presyo** publishes weekly average and daily range retail prices for NCR markets as PDFs, not an API. Covers raw goods (rice, fish, meat, eggs, vegetables, cooking oil, sugar). No brands, no packaged goods. PDF layout changed between 2024 and 2025, so parsing is fragile. For v1, hardcode about 30 items and update by hand.
- **PSA OpenStat** has retail price data from the CPI retail price survey. Lower frequency. Optional reference only.
- **Store websites**: decided to skip scraping. Prices are mostly not updated, scraping can violate terms of use, and online prices may not match in-store. If ever used, only for brand and pack size names, never trusted prices.
- **Receipts** are the primary long-term source. This also solves the fact that the developer cannot provide Manila prices.
- Nutrition tracking and a linear programming diet optimizer were considered and dropped. She does not care about unit price, and she is not asking for nutrition optimization. If nutrition is ever added, let her set her own targets, include a note that it is a budgeting helper and not medical advice, and consider FNRI food composition tables (not verified).

## 7. Technical architecture

### Android app
- Kotlin, Jetpack Compose, single activity.
- Room (SQLite) for local data. Offline first. The app must work fully with no backend in Phase 1.
- MVVM with ViewModels and Kotlin Flow.
- Retrofit or Ktor client for the backend in Phase 2 and later.
- CameraX for receipt photos.

### Backend (Phase 2 onward)
- Python and Flask (the developer's main stack).
- Hosts the DA estimates JSON file.
- Receipt endpoint: accepts an image, calls a vision capable LLM, returns structured items for the app to confirm.
- Spreadsheet import endpoint: accepts pasted text or a file, returns cleaned items.
- Meal suggestion endpoint (Phase 4): accepts budget, mood, pantry items, and known prices, returns meal ideas with costs.
- LLM provider is open (Claude API or a self-hosted model through Ollama). **The API key lives only on the backend, never inside the app.**
- Add simple rate limiting since it is a personal app on a public URL.

### Suggested endpoints
- `GET /prices/da` returns the DA estimate file with a last updated date
- `POST /receipt/parse` image in, items out
- `POST /list/import` messy text in, items out
- `POST /meals/suggest` constraints in, meals out

## 8. Data model (Room)

- **Store**: id, name
- **Item**: id, name, category (optional), is_raw (for DA matching)
- **Product**: id, item_id, brand (nullable), pack_size_label (nullable), pieces_per_pack (nullable), pieces_per_meal (nullable)
- **PricePoint**: id, product_id (or item_id), store_id (nullable), price, source (receipt, manual, da_estimate), recorded_at
- **ShoppingList**: id, store_id, budget (nullable), created_at, status
- **ListEntry**: id, list_id, product_id or free text name, quantity, estimated_price, actual_price (nullable), checked
- **Settings**: budget period, snack budget, estimate mode (safe max or usual)

Everything except name and price should be nullable so the list stays friction free.

## 9. Screens

1. **List screen** (home): running total pinned at top, list below, quick add row at bottom, store chip.
2. **Item editor** (bottom sheet, not a full page): price, plus/minus, optional pack info.
3. **Done shopping**: optional receipt photo, then confirm screen.
4. **Budget and snacks** (Phase 3).
5. **Meals tab** (Phase 4).
6. **Price history** per item.

## 10. Non-goals

- No checkout, payments, or ordering.
- No accounts or login for v1.
- No social features.
- No price per kg comparisons as a main feature.
- No scraping of store websites.

## 11. Risks

- Too many fields at item entry will make her quit. Keep optional things optional.
- Receipt OCR on crumpled or blurry photos will make mistakes, so the confirm step is mandatory.
- DA prices are NCR only and may not match her store, so always label them as estimates.
- A max estimate for a whole week plan can look scary. Consider a toggle between safe estimate and usual price.

## 12. Open questions

- Which stores does she usually shop at (supermarket, palengke, mix)?
- Does she cook for one or for a family?
- Will she keep receipts, or is a photo after each trip too much?
- Release publicly or personal use only? This affects accounts, privacy, and polish.
- Which LLM provider for the backend?
- Does her old spreadsheet have a consistent layout?

## 13. Build order

1. Phase 1 only. Ship it to her phone and have her use it for one real shopping trip.
2. If she prefers it to the spreadsheet, continue. If not, fix the friction before adding anything.
3. Then phases 2, 3, 4 in order.
