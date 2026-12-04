import { useCallback, useSyncExternalStore } from 'react';

import {
  getLocalRevision,
  peekLocalData,
  subscribeLocalData,
  type LocalData,
} from '@/services/local/db';

interface Snapshot<T> {
  revision: number;
  value: T;
}

/**
 * Derived snapshots are cached per query key and store revision. Several
 * screens watching the same collection therefore share one filter/sort pass,
 * and a screen that remounts renders its data on the very first frame instead
 * of flashing an empty loading state.
 */
const snapshots = new Map<string, Snapshot<unknown>>();
const MAX_SNAPSHOTS = 256;

function readSnapshot<T>(key: string, compute: (data: LocalData) => T): Snapshot<T> {
  const revision = getLocalRevision();
  const cached = snapshots.get(key) as Snapshot<T> | undefined;
  if (cached && cached.revision === revision) return cached;

  const data = peekLocalData();
  // `getLocalRevision` only advances once data exists, so this is defensive.
  const value = compute(data as LocalData);
  const snapshot: Snapshot<T> = { revision, value };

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
 */
export function useLocalQuery<T>(
  key: string,
  compute: (data: LocalData) => T,
): LocalQueryResult<T> {
  // `compute` may be a fresh closure per render; the snapshot cache is keyed by
  // `key`, so callers must encode every selector input in the key.
  const getSnapshot = useCallback(() => {
    if (!peekLocalData()) return null;
    return readSnapshot(key, compute);
  }, [key, compute]);

  const snapshot = useSyncExternalStore(subscribeLocalData, getSnapshot, getSnapshot);

  return snapshot ? { data: snapshot.value, loading: false } : { data: null, loading: true };
}
