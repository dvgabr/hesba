# Data model

All records live in one local `LocalData` document. Timestamps are epoch
milliseconds. Money is stored as integer piasters (`*Minor`) and formatted with
the selected currency in the UI. Quantity is a decimal number plus a separate
unit string so `2 kg` and `2 bottles` remain distinct.

## Local sections

| Section | Purpose |
| --- | --- |
| `categories` | Id/color/icon plus one free-text name |
| `shoppingLists` | List metadata, status, cached item counts and totals |
| `items` | Requested product snapshot, quantity/unit, category and purchase result |
| `products` | Reusable catalog with normalized names for search |
| `purchases` | Immutable purchase history and expense facts |
| `purchaseIntents` | Idempotent local record of a finalization attempt |
| `savings` | Cash, foreign-currency and gold holdings with a recorded cost basis |
| `dues` | Payable/receivable records with nested partial payments |
| `activityLogs` | Local timeline of list/item/purchase actions |

## Core shapes

Defined in `src/types/domain.ts` (single source of truth):

- `ShoppingList`, `ShoppingListItem`, `ItemStatus`, `ListStatus`
- `Product`, `Category`, `QuantityUnit`
- `Purchase`, `PurchaseIntent`, `PurchaseOutcome`
- `SavingsAsset`, `SavingsKind`
- `Due`, `DuePayment`, `DueType`, `DueCategory`
- `ActivityLog`, `AppSettings`, `Session`

A product has one `name` field. Search normalization also handles Arabic
spelling variants for matching, but the stored display name is exactly what the
user typed.

## Integrity rules

1. A purchase is created at most once per shopping-list item.
2. Product name edits never mutate `purchases.productNameSnapshot`.
3. Archived products remain in the catalog so history still resolves.
4. Deleting a list never deletes historical purchases.
5. Expense dashboards aggregate only `purchases`, never requested quantities.
6. Purchase records include outcome, actual quantity, total price, unit price,
   category snapshot, timestamp and optional store/notes.
7. Savings `amountMinor` is the recorded cost basis; gold and foreign-currency
   values are re-computed from live rates without mutating the stored record.
   `originalBaseValueMinor` keeps the preferred-currency basis captured at save
   time so gains and losses remain meaningful.
8. Due payments are nested inside the due record so a payment and its balance
   update stay atomic. Payments cannot exceed the remaining balance, and a due
   amount cannot be lowered below what has already been collected.
