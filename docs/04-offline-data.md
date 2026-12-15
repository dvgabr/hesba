# Offline data behavior

The app is offline-only by design. Every operation works the same with or without
network access because there is no network operation to wait for.

## Write lifecycle

1. The user edits a list, item, product or purchase.
2. A repository calls `mutateLocalData()`.
3. The mutation is applied to the in-memory cache, written to SQLite in one
   transaction, then published to watchers.
4. The UI updates immediately from the persisted record.

## Restarts

On startup, `readLocalData()` loads every collection from SQLite. If the
cache is empty, default categories are seeded. No data is deleted while waiting
for an acknowledgement because there is no remote acknowledgement.

## Conflicts

There are no concurrent devices in the device-only model. Within one app,
mutations are serialized by `mutateLocalData()` and receive `updatedAt`/`updatedBy`
metadata. Purchase retries remain safe through item-keyed purchase IDs.

## Limitations

- No merge strategy is needed for simultaneous edits from two devices because
  there are no shared devices.
- Restoring from a CSV is not implemented; export is a backup, not a restore flow.
- Real-device verification is still required before claiming production readiness.
