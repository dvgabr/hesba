# Implementation roadmap

Status legend: `[x]` implemented, `[ ]` next.

## Foundation `[x]`
- Expo 58 + TypeScript strict + NativeWind + Expo Router + EAS config
- Root drawer with links to every section and quick actions, while bottom tabs keep the main screens
- Local profile, one free-text name field, theme/currency preferences
- Domain types, Zod schemas, money/date/price/search/chart utilities + tests

## Shopping lists and catalog `[x]`
- List CRUD, status workflow, item add/edit/remove, custom units
- Product catalog with search, duplicate detection, reuse and suggestions
- Category grouping, icons/colors and subtotals
- Detail screens as root stacks (`/list`, `/product`, `/categories`) with a persistent back-to-home action

## Purchases and analytics `[x]`
- Admin-equivalent local purchase workflow with outcome and actual price
- Idempotent purchase finalization, immutable history and price statistics
- Expenses dashboard with line, donut and bar charts plus top products
- Working price history chart on product detail

## Device-only conversion `[x]`
- Removed Firebase, auth, households, push notifications, NetInfo and sync code
- AsyncStorage-backed repositories and watchers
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
- Dues and savings included in the CSV export

## Verification `[x]`
- `npx tsc --noEmit`, `npx expo lint`, `npm test` and `npx expo export --platform web` pass
- 35 test suites / 125 tests cover pure logic, local repository behavior, backup round-trips and navigation

## Remaining `[ ]`
- Real-device smoke test for CSV share sheet and AsyncStorage restart persistence
- Optional CSV restore flow
- Optional budgets, receipt attachments and recurring templates
