# Implementation roadmap

Status legend: `[x]` implemented, `[ ]` next.

## Foundation `[x]`
- Expo 58 + TypeScript strict + NativeWind + Expo Router + EAS config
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

## Verification `[x]`
- `npx tsc --noEmit`, `npx expo lint`, `npm test` and `npx expo export --platform web` pass
- 14 test suites / 41 tests cover pure logic and local repository behavior

## Remaining `[ ]`
- Real-device smoke test for CSV share sheet and AsyncStorage restart persistence
- Optional CSV restore flow
- Optional budgets, receipt attachments and recurring templates
