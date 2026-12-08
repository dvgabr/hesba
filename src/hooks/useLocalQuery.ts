import { useCallback, useSyncExternalStore } from 'react';

import {
  getCollectionRevisions,
  LOCAL_COLLECTIONS,
  peekLocalData,
  subscribeLocalData,
  type LocalCollection,
  type LocalData,
} from '@/services/local/db';

interface Snapshot<T> {
  /** Revision of every collection this query depends on. */
  signature: string;
  value: T;
}

/**
 * Derived snapshots are cached per query key. A snapshot is only recomputed
 * when one of the collections the query depends on changed, so editing a
 * shopping-list item leaves the product catalog, purchase history and expense
 * charts untouched (same object in, same render out).
 *
 * Several screens watching the same collection share one filter/sort pass, and
 * a screen that remounts renders its data on the very first frame instead of
 * flashing an empty loading state.
 */
const snapshots = new Map<string, Snapshot<unknown>>();
const MAX_SNAPSHOTS = 256;

function currentSignature(deps?: readonly LocalCollection[]): string {
  const revisions = getCollectionRevisions();
  let signature = '';
  for (const collection of deps ?? LOCAL_COLLECTIONS) {
    signature += `${collection}:${revisions[collection]}|`;
  }
  return signature;
}

function readSnapshot<T>(
  key: string,
  compute: (data: LocalData) => T,
  deps?: readonly LocalCollection[],
): Snapshot<T> | null {
  const signature = currentSignature(deps);
  const cached = snapshots.get(key) as Snapshot<T> | undefined;
  if (cached && cached.signature === signature) return cached;

  const data = peekLocalData();
  // `getCollectionRevisions` only advances once data exists, so this is defensive.
  if (!data) return null;

  const snapshot: Snapshot<T> = { signature, value: compute(data) };

  if (snapshots.size > MAX_SNAPSHOTS) snapshots.clear();
  snapshots.set(key, snapshot as Snapshot<unknown>);
  return snapshot;
}

export interface LocalQueryResult<T> {
  data: T | null;
  loading: boolean;
}

/**
 * Subscribes to the local store and returns a memoized projection of it.
 *
 * The query key must contain everything the selector depends on (IDs, filters,
 * limits), because `compute` is intentionally read through a ref: a new
 * function identity per render must not invalidate the cached snapshot.
 *
 * `deps` lists the collections the projection reads. It is optional for
 * backwards compatibility, but passing it is what makes a mutation local: a
 * query whose collections did not change returns the previous snapshot object
 * and React skips the re-render entirely.
 */
export function useLocalQuery<T>(
  key: string,
  compute: (data: LocalData) => T,
  deps?: readonly LocalCollection[],
): LocalQueryResult<T> {
  // `compute` may be a fresh closure per render; the snapshot cache is keyed by
  // `key`, so callers must encode every selector input in the key.
  const getSnapshot = useCallback(
    () => readSnapshot(key, compute, deps),
    [key, compute, deps],
  );

  const snapshot = useSyncExternalStore(subscribeLocalData, getSnapshot, getSnapshot);

  return snapshot ? { data: snapshot.value, loading: false } : { data: null, loading: true };
}
