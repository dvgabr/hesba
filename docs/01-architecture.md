# Architecture

## Decisions

| Concern | Decision | Reason |
| --- | --- | --- |
| Navigation | Expo Router with file routes in `src/app/` | Required by project rules. A root drawer holds every screen link; the main sections stay in the `(tabs)` bottom navigator, and each section owns a nested stack for its detail/form screens. |
| Storage | SQLite (`expo-sqlite`) behind `src/services/local/db.ts` | Device-only app: one durable local store written in transactions, no app backend, and local records never leave the device. |
| Server state | Local subscriptions via `watchLocalRows` | Repository APIs update immediately and notify hooks after every mutation. |
| Derived data | Pure utils + `useMemo` in hooks/screens | Expenses, price statistics and suggestions are derived from local records, never stored as a second source of truth. |
| UI state | Zustand | Small stores for the local profile and theme/currency preferences. |
| Forms | React Hook Form + Zod | Validation schemas shared by form UI and domain boundaries. |
| Charts | `react-native-svg` line/donut, native views for bars | Explicit pixel dimensions make charts render reliably on native and web; no extra native module. |
| Icons | `@expo/vector-icons` (Ionicons for tabs, Material Community Icons for categories) | SDK-compatible vector icons stay sharp at every density and support theme colors. |
| Pictures | `expo-image-picker` for the picker; files are copied into `note-images/` under the document directory. A catalogue product keeps one picture (`imageFileName`); a shopping-list item keeps a gallery on its note (`noteImages`) | The picker's uri is temporary, so the copy is what makes a picture survive a restart. One product picture serves the card, the product screen and the list row; the item's pictures belong to that list, so the same product on two lists can carry different notes. |
| Categories | Full local CRUD in Settings → Manage categories | Users can rename, recolor and change icons; deletion is blocked while a category is referenced. |
| Language | English and Arabic, switched at runtime | Strings live in `src/localization`, layout direction is set once at the root, and product/category names stay free text in any script. |
| Currency | Integer minor units (piasters) | Avoids floating-point drift; EGP is the default display currency. |
| Live rates | Public gold/FX quotes, shown read-only | Savings are always valued from the latest fetched market data; users cannot accidentally diverge from the live rate. |
| Privacy | Settings → Privacy screen | States that records are stored only on the device, explains optional public rate calls, and lists support contacts. |
| Screenshots | `enableScreenCaptureGuard()` in `services/security/screenCapture.ts`, called once from `AppEffects` | Balances must not leak through a screenshot or the app switcher. Android sets `FLAG_SECURE`; iOS hides the content from captures. The module loads lazily, so web and an older binary simply run without the guard. |
| Validation text | Zod messages are keys into `src/localization/validation.ts`, read through `useFieldError()` | An Arabic form never answers in English; an untranslated message falls back to a short localized sentence instead of English. |

## Layers

```
src/app/                 Route screens only (no business logic)
src/components/          Reusable presentational/common/chart components
src/features/<domain>/   Hooks, repositories and domain logic per feature
src/services/local/      SQLite store, migration, watchers, seeding, activity logging
src/services/export/     CSV file creation and native share sheet
src/store/               Zustand stores (session and preferences)
src/utils/               Pure, unit-tested logic (money, prices, dates, search, CSV)
src/types/               Shared domain types
src/localization/        One fixed UI strings object
src/theme/               Color tokens
```

Business rules live in `src/utils` or feature services, never inside screens.
Data access is isolated in repositories under `src/features/*/repository.ts`.

## Data flow

1. A screen calls a feature hook such as `useShoppingLists`.
2. The hook subscribes to the local database through a repository watcher.
3. A mutation calls a repository function, which writes to SQLite in one transaction.
4. The local cache is updated immediately and published to watchers.
5. The UI re-renders from the same records that were persisted.

There is no remote app backend, account, household membership, push
notification, synchronization path, or device-status badge in the UI. Public
FX/gold APIs are optional and only return market rates; they never receive local
records.

## Dashboard sections

The home screen renders every section by default. Five preferences in the same
store — `homeShowSavings`, `homeShowZakat`, `homeShowTrend`, `homeShowCategory`,
`homeShowDues` — hide the Savings card, the Zakat card, the spending trend chart,
the category breakdown and the upcoming-dues list without touching any data, and
the Settings screen exposes them under **Home screen**. They are saved with the
other preferences and carried in JSON backups; backups written before the
switches existed restore with every section visible.
