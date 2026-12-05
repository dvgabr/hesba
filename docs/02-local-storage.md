# Local storage, CSV export and full backup

## Storage

`src/services/local/db.ts` is the only durable data gateway. It stores one JSON
document in AsyncStorage under `family-expenses-local-db-v1` and keeps an
in-memory cache so watchers can read synchronously.

- First launch seeds 14 default categories.
- Categories support create, update and delete from Settings → Manage categories;
  a category referenced by a product, list item or purchase cannot be deleted.
- `mutateLocalData()` applies a mutation, persists it, then publishes to subscribers.
- `replaceLocalData()` swaps the whole document (used by backup restore): the new
  state is normalized, published so mounted screens re-read it, then persisted.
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

- Sections: profile, preferences, shopping lists, list items, products, purchases,
  purchase intents, savings, dues, due payments, categories and activity log.
- Every stored field is included (household ids, audit timestamps, correction
  history, Arabic names, favorites and image references).
- Values are quoted, dates are ISO-8601, money uses decimal major units.
- A UTF-8 BOM and CRLF line endings keep the file readable in spreadsheet apps.
- The file is a human-readable report; the app never uploads it anywhere.

## Full backup and restore

Settings → **Full backup** writes the entire local database plus the profile and
preferences to one JSON file (`family-expenses.backup`, version 1).

- `src/utils/backup.ts` defines the Zod schema, `buildBackup()` and
  `parseBackup()`. Invalid, truncated or newer-version files are rejected with a
  readable error before anything is changed.
- `src/services/transfer/backup.ts` writes the file and opens the system picker.
- Restoring asks for confirmation, shows what will be replaced, then calls
  `replaceLocalData()`. The whole document is replaced — not merged — so lists,
  products, purchases, savings, dues, categories, activity and settings match the
  backup exactly.
- Restore is available in the mobile app only; the web build shows a clear error.
- `backupToLocalData()` sets `seededProducts: true` so the bundled catalog is not
  merged into a restored backup.

## Limitations

- Data belongs to one device. There is no automatic cross-device sync; move data
  with a full backup file.
- Clearing app data removes the local database; export a backup before uninstalling.
- OS-level storage pressure or a faulty AsyncStorage write can lose data, so
  periodic full backups are recommended for important records.
