# Local storage and CSV backup

## Storage

`src/services/local/db.ts` is the only durable data gateway. It stores one JSON
document in AsyncStorage under `family-expenses-local-db-v1` and keeps an
in-memory cache so watchers can read synchronously.

- First launch seeds 14 default categories.
- Categories support create, update and delete from Settings → Manage categories;
  a category referenced by a product, list item or purchase cannot be deleted.
- `mutateLocalData()` applies a mutation, persists it, then publishes to subscribers.
- `watchLocalRows()` lets repositories expose the existing live-query API.
- Data survives app restarts because AsyncStorage is durable on device.

The internal constants `local-user` and `local-household` exist only to keep
domain records well-formed; they are not accounts or shared workspaces.

## Purchase integrity

Purchase finalization is local and idempotent. The purchase document ID is derived
from the shopping-list item ID (`purchaseDocumentId(itemId)`), so retrying a
purchase cannot create a second purchase or inflate expenses. Product snapshots
are copied onto each purchase, so renaming a catalog product never rewrites
history.

## CSV export

Settings → **Export all data (CSV)** writes one labelled file to the app document
directory and opens the native share sheet.

- Sections: profile, shopping lists, list items, products, purchases, purchase
  intents, categories and activity log.
- Values are quoted, dates are ISO-8601, money uses decimal major units.
- A UTF-8 BOM and CRLF line endings keep the file readable in spreadsheet apps.
- The file is a manual backup; the app never uploads it anywhere.

## Limitations

- Data belongs to one device. There is no cross-device sync or cloud restore.
- Clearing app data removes the local database; export a CSV before uninstalling.
- OS-level storage pressure or a faulty AsyncStorage write can lose data, so
  periodic CSV export is recommended for important records.
