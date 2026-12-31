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
| `items` | Requested product snapshot, quantity/unit, category, purchase result, and the note with its picture gallery |
| `products` | Reusable catalog with normalized names, optional manual synonyms, a plain-text note and one picture |
| `purchases` | Immutable purchase history and expense facts |
| `purchaseIntents` | Idempotent local record of a finalization attempt |
| `savings` | Cash, foreign-currency and gold holdings with a recorded cost basis |
| `dues` | Payable/receivable records with nested partial payments |
| `activityLogs` | Local timeline of list/item/purchase actions |

## Core shapes

Defined in `src/types/domain.ts` (single source of truth):

- `ShoppingList`, `ShoppingListItem`, `ItemStatus`, `ListStatus`
- `Product`, `Category`, `QuantityUnit`
- `NoteImage` (a picture on a list item's note)
- `Purchase`, `PurchaseIntent`, `PurchaseOutcome`
- `SavingsAsset`, `SavingsKind`
- `Due`, `DuePayment`, `DueType`, `DueCategory`
- `ActivityLog`, `AppSettings`, `Session`

A product has one `name` field. Search normalization also handles Arabic
spelling variants and common product synonyms for matching (for example `توم`
auto-corrects to `ثوم` and `لمون` to `ليمون`), but the stored display name is
exactly what the user typed. `Product.synonyms` stores optional user-entered
alternate/command names; typing one in Quick Add or search matches that
product and corrects to its catalogue name.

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
9. Pictures belong to exactly one record: a catalogue product's single picture
   (`Product.imageFileName`), or the gallery on one shopping-list item's note
   (`ShoppingListItem.noteImages`). A picture added from a list never lands on
   the catalogue product, and the product's picture never appears as an item
   picture.
10. A record's pictures are written, refused and deleted with that record. The pictures are nested rows
   on the product (`noteImages`), so the note is written, refused and deleted as
   one record: a picture is never saved while the note that holds it is not.
10. A picture row stores the file *name* inside `note-images/`, never an absolute
    path, because the document directory moves between installs on iOS. The uri
    is resolved from `Paths.document` every time the picture is drawn.
11. A picture whose file is missing keeps its row. The screen shows it as
    missing instead of silently dropping it, so the user decides whether to
    remove the entry; deleting a product deletes its picture rows in the same
    transaction and the files only after that commit.
