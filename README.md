<p align="center">
  <img src="assets/icon.png" width="120" alt="Hesba app icon" />
</p>

<h1 align="center">حِسبة · Hesba</h1>

<p align="center">
  Offline-first household shopping, spending, savings, dues and zakat — in your pocket, on your device only.
</p>

<p align="center">
  <a href="https://github.com/dvgabr/hesba/actions/workflows/ci.yml"><img src="https://github.com/dvgabr/hesba/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green.svg" alt="MIT" /></a>
</p>

Hesba is a mobile app for one household's everyday money: a shared shopping list you
actually shop from, a product catalog that remembers what things cost, a monthly
expenses view, savings in cash/foreign currency/gold, money you owe and money owed to
you, and a zakat tracker with Nisab and Hawl. It works with no account, no server and
no network. Every record lives in a local SQLite database on the phone.

Built with Expo SDK 58, React Native 0.88, TypeScript (strict), Expo Router and
NativeWind, in English and Arabic with full RTL.

## What's inside

| Area | What it does |
| --- | --- |
| Shopping lists | Lists with status, items grouped by category with subtotals, custom units, purchase workflow with actual quantity and price, undo |
| Quick add | Type or dictate a line in English or Egyptian Arabic (`2 كيلو طماطم بـ 30`) and get a product, quantity, unit, category and price; spoken numbers are understood |
| Product catalog | Reusable products with normalized Arabic/English search, duplicate detection, favorites, price history and a price chart |
| Expenses | Monthly total, previous-month comparison, spending trend, category donut and bar charts, top products |
| Savings | Cash, foreign currency and gold holdings valued at live rates, with cost basis and gain/loss |
| Dues | Payables and receivables with partial payments, per-person balances and history |
| Zakat | Zakatable assets and liabilities, gold/silver Nisab, Hawl scheduling, immutable confirmed cycles, payments, corrections and audit trail |
| Data | Full CSV export, full JSON backup and restore, list import, all through the system share sheet |

Every screen is in `src/app/`, every feature owns its repository and hooks in
`src/features/`, and all business rules are pure functions in `src/utils/` with tests.

## Getting started

Requires Node 22 or newer.

```bash
npm ci                 # install
npx expo start         # dev server: press a for Android, i for iOS, w for web
```

Voice quick add uses `expo-speech-recognition`, which is not part of Expo Go. To try
it, run a development build:

```bash
npx expo run:android   # or: npx expo run:ios
# or, in the cloud:
npx eas-cli build --profile development
```

## Scripts

| Command | Purpose |
| --- | --- |
| `npx expo start` | Dev server |
| `npx tsc --noEmit` | Typecheck |
| `npx expo lint` | Lint |
| `npm test` | Jest suite (58 suites / 423 tests) |
| `npx expo export --platform web` | Bundle the web build, catches route and import errors |
| `npx expo-doctor` | Dependency and config check |
| `npm run build` | Prebuild Android and assemble a release APK locally |

## Shipping

`eas.json` defines `development`, `preview` and `production` profiles, each with an
update channel. Two things are still needed before a store build:

1. `npx eas-cli init` to link the project, which writes `extra.eas.projectId` into
   `app.json`.
2. `npx expo install expo-updates` to enable over-the-air updates. The channels in
   `eas.json` and `runtimeVersion` in `app.json` are already in place, so nothing else
   changes once the package is added.

## Data and privacy

- There is no account and no backend. Records are written to `hesba.db` in the app's
  private storage and never leave the device except through a backup or CSV export the
  user shares themselves.
- Two public endpoints are called only when the user turns live rates on:
  `api.gold-api.com` (gold spot) and `open.er-api.com` (FX). They receive no local
  records. iSagha's public price page is parsed for the Egyptian gold market.
- The in-app Privacy screen states the same thing in both languages.

Zakat rulings shown in the app are tracking options, not a fatwa. The Hijri calendar
is tabular, so a date can differ by a day from local observation.

## Documentation

- [`docs/01-architecture.md`](docs/01-architecture.md) — layers, data flow, decisions
- [`docs/02-local-storage.md`](docs/02-local-storage.md) — SQLite store, migration, CSV and backup
- [`docs/03-data-model.md`](docs/03-data-model.md) — the local document shape
- [`docs/04-offline-data.md`](docs/04-offline-data.md) — write lifecycle and limitations
- [`docs/05-roadmap.md`](docs/05-roadmap.md) — what is done and what is next
- [`docs/10-testing.md`](docs/10-testing.md) — test strategy
- [`docs/11-zakat.md`](docs/11-zakat.md) — zakat module in depth

`AGENTS.md` holds the working rules for contributors and coding agents. Sections from
the original multi-user/Firebase specification are kept there for history only; the
current product is device-only, as stated at the top of that file.

## Known gaps

- Budgets, recurring list templates and receipt attachments are not built yet.
- No push or local notifications: the Zakat module computes Hawl reminders but nothing
  schedules them.
- Real-device verification of the CSV share sheet, restart persistence and native voice
  recognition is still outstanding.
- The backup file is plain JSON. Treat it as sensitive.

## License

MIT — see [LICENSE](LICENSE).
