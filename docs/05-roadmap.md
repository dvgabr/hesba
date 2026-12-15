# Implementation roadmap

Status legend: `[x]` implemented, `[ ]` next.

## Foundation `[x]`
- Expo 58 + TypeScript strict + NativeWind + Expo Router + EAS config
- Root drawer with links to every section and quick actions, while bottom tabs keep the main screens
- Local profile, one free-text name field, theme/currency preferences
- Settings switches hide the dashboard Savings card, Zakat card, spending trend, category breakdown and upcoming dues (`homeShowSavings` / `homeShowZakat` / `homeShowTrend` / `homeShowCategory` / `homeShowDues`, all visible by default and stored in backups)
- Domain types, Zod schemas, money/date/price/search/chart utilities + tests

## Shopping lists and catalog `[x]`
- List CRUD, status workflow, item add/edit/remove, custom units
- Product catalog with search, duplicate detection, reuse and suggestions
- Category grouping, icons/colors and subtotals, with pending items kept above purchased ones inside each group
- Detail screens as root stacks (`/list`, `/product`, `/categories`) with a persistent back-to-home action

## Purchases and analytics `[x]`
- Admin-equivalent local purchase workflow with outcome and actual price
- Idempotent purchase finalization, immutable history and price statistics
- Expenses dashboard with line, donut and bar charts plus top products
- Working price history chart on product detail
- Home widgets for the six-month spending trend and this month's top categories

## Device-only conversion `[x]`
- Removed Firebase, auth, households, push notifications, NetInfo and sync code
- SQLite-backed repositories and watchers
- CSV export of all local data via `expo-file-system` + `expo-sharing`
- One fixed UI language; names accept Arabic or any script
- Bottom navigation stays visible on detail screens

## Savings and dues `[x]`
- Cash, USD/foreign-currency and gold holdings valued at live exchange and gold rates
- Read-only live rates panel: USD/SAR conversions and 21K/24K gold prices per gram
- Recorded cost basis with gain/loss amount and percentage per holding
- Home privacy toggle masks monetary values across dashboard cards
- Privacy screen explaining on-device storage, optional public rate calls, support contacts and a dedication section
- Payable/receivable dues with partial and full payments, filters, per-person balances and payment history
- Home widget listing the next open payables and the total still owed
- Dues and savings included in the CSV export

## Quick add `[x]`
- Floating action anchored to the bottom-start corner (left in English, right in Arabic) with a small bounce animation; hidden on detail/form screens, while the keyboard is open, and on the quick-add screen itself
- Also listed in the drawer and available as a button inside each open list
- The floating action opens a list picker for active/draft lists; opening from a list fixes that list and returns there
- Free-text parser for English and Arabic lines, including Arabic-Indic digits, unit aliases and optional prices
- Voice input via `expo-speech-recognition` on iOS, Android and supported browsers; the native package is loaded lazily so Expo Go or an older binary shows "not available" instead of crashing. Spoken numbers are converted to digits ("two kilos… fifty" / "كيلوين… بخمسين") before parsing
- Microphone permission is checked without prompting on open and requested on the first tap. A still-requestable denial shows a retry message; a permanent block switches the button to `mic-off`, explains the fix and offers **Open settings** on native (browser site permissions on web)
- Live preview shows the resolved name, quantity, unit, inferred category and whether the line is a purchase
- Missing catalog products are created directly; existing products are reused by normalized name, plural form or a conservative one-letter typo (`tomoto` → `Tomato`)
- A line with a price creates the item, a finalized purchase, the expense and the price-history entry immediately; a line without a price becomes a pending item
- The batch is written in one local mutation and is refused for completed/archived lists

## Verification `[x]`
- `npx tsc --noEmit`, `npx expo lint`, `npm test` and `npx expo export --platform web` pass (the web export needs `wasm` in `metro.config.js` `assetExts`, because `expo-sqlite`'s web build imports a WebAssembly module)
- 58 test suites / 423 tests cover pure logic, local repository behavior, quick add parsing/matching, spoken number conversion, permission states, backup round-trips and navigation
- Browser-verified floating quick-add action, list picker, English/Arabic preview, purchase write, blocked-microphone messaging and recovery; voice recognition needs a development build for native speech modules
- The speech package is validated before use, so a build whose package resolves without the native module reports "voice not available" instead of crashing on `addListener`

## Remaining `[ ]`
- Real-device smoke test for CSV share sheet and SQLite restart persistence
- Optional CSV restore flow
- Optional budgets, receipt attachments and recurring templates
