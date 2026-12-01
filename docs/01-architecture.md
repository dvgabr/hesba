# Architecture

## Decisions

| Concern | Decision | Reason |
| --- | --- | --- |
| Navigation | Expo Router with file routes in `src/app/` | Required by project rules; tab screens live in `(tabs)`, while detail stacks (`list`, `product`, `categories`) sit on the root stack. Expo Router 58 redirects focused hidden tabs to the first tab, so detail routes must not be declared as `href: null` tabs. |
| Storage | AsyncStorage behind `src/services/local/db.ts` | Device-only app: one durable local store, no backend or network dependency. |
| Server state | Local subscriptions via `watchLocalRows` | Repository APIs update immediately and notify hooks after every mutation. |
| Derived data | Pure utils + `useMemo` in hooks/screens | Expenses, price statistics and suggestions are derived from local records, never stored as a second source of truth. |
| UI state | Zustand | Small stores for the local profile and theme/currency preferences. |
| Forms | React Hook Form + Zod | Validation schemas shared by form UI and domain boundaries. |
| Charts | `react-native-svg` line/donut, native views for bars | Explicit pixel dimensions make charts render reliably on native and web; no extra native module. |
| Icons | `@expo/vector-icons` (Ionicons for tabs, Material Community Icons for categories) | SDK-compatible vector icons stay sharp at every density and support theme colors. |
| Categories | Full local CRUD in Settings → Manage categories | Users can rename, recolor and change icons; deletion is blocked while a category is referenced. |
| Language | One fixed English UI | Product and category names are single free-text fields; users can type Arabic or any script. |
| Currency | Integer minor units (piasters) | Avoids floating-point drift; EGP is the default display currency. |

## Layers

```
src/app/                 Route screens only (no business logic)
src/components/          Reusable presentational/common/chart components
src/features/<domain>/   Hooks, repositories and domain logic per feature
src/services/local/      AsyncStorage database, watchers, seeding, activity logging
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
3. A mutation calls a repository function, which writes to AsyncStorage once.
4. The local cache is updated immediately and published to watchers.
5. The UI re-renders from the same records that were persisted.

There is no remote API, account, household membership, push notification,
synchronization path, or device-status badge in the UI.
