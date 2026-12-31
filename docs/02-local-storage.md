# Local storage, CSV export and full backup

## Storage

`src/services/local/db.ts` is the only durable data gateway. `src/services/local/sqliteStore.ts`
keeps every collection in its own SQLite table (`rid`, `ord`, `json`) and `db.ts`
holds an in-memory cache so watchers can read synchronously. A save writes only
the rows that changed, inside one transaction, with `PRAGMA journal_mode = WAL`
and `synchronous = FULL`, so a crash or a full disk leaves either the old state
or the new one.

- First launch seeds 15 default categories. Upgrades add newly introduced
  defaults once (tracked by `seedVersion`) without resurrecting a category the
  user deleted, and move old generic seeded grocery items into their specific
  dairy/bakery categories.
- Categories support create, update and delete from Settings → Manage categories;
  a category referenced by a product, list item or purchase cannot be deleted.
- `mutateLocalData()` applies a mutation, persists it, then publishes to subscribers.
- `replaceLocalData()` swaps the whole document (used by backup restore): the new
  state is normalized, published so mounted screens re-read it, then persisted.
- `watchLocalRows()` lets repositories expose the existing live-query API.
- Data survives app restarts because SQLite is durable on device, so a committed
  purchase survives a battery pull rather than only an app crash.
- A store written by an earlier build in AsyncStorage is imported once into SQLite
  on first launch (`src/services/local/legacyStore.ts`). The old values stay in
  place as a safety copy, and unreadable rows are quarantined, never overwritten.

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

## Product note pictures

Pictures are the only data this app keeps outside SQLite: each one is a file in
`note-images/` inside the document directory, plus a reference stored with the
record that owns it. Two records own pictures:

- a catalogue product keeps **one picture** (`Product.imageFileName`), shown on
  its card, on the product screen and on its row inside a list; it can be
  replaced or removed;
- a shopping-list item keeps a **gallery on its note**
  (`ShoppingListItem.noteImages`), added from the item's edit screen. The item is
  a separate record from the catalogue product, so the same product on two lists
  can carry different notes and different pictures.

- The picker's uri is temporary (Android clears it, iOS deletes it with the
  cache), so every picture is copied into the app's own folder before its row is
  written. A note that kept only the picker's uri would lose its picture on the
  next launch.
- The row stores the file name, never the path: the document directory changes
  between installs on iOS, so a stored absolute uri would stop resolving.
- The copy happens first and the row second, and a refused row deletes the copy
  again. Removing a picture deletes the row first and the file second, so a file
  left behind is unused space rather than a note pointing at nothing.
- Deleting a product removes its picture reference in the same transaction and
  the file once that commit lands. Archiving a product keeps it. A list item's
  pictures go with the item, and with the whole list when it is deleted.
- A sweep at launch deletes any file in `note-images/` that no product or list
  item points at any more, which covers a removed item, a deleted list and a copy
  whose row was refused.
- A missing file — a restored backup, cleared storage, a format the device cannot
  decode — keeps its row, and the screen shows a "picture missing" tile instead
  of a blank square. The note text is untouched and the user removes the entry
  from the product form.
- One note holds up to 12 pictures (`MAX_NOTE_IMAGES`).
- The JSON backup and the CSV report carry the references, not the bytes, the
  same way they carry `imageUrl`. A backup restored on another device brings the
  note text and the picture rows; those pictures show as missing until they are
  added again there.

## Limitations

- Data belongs to one device. There is no automatic cross-device sync; move data
  with a full backup file.
- Clearing app data removes the local database; export a backup before uninstalling.
- A failed write is rolled back and reported to the caller, but a wiped device or
  a reinstalled app still loses the data, so periodic full backups are
  recommended for important records.
- Picture files are not part of a backup file: only the note text and the picture
  references travel with it.
