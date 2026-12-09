import AsyncStorage from '@react-native-async-storage/async-storage';

import type { LocalCollection, LocalData, RecoveryState } from './db';
import { LOCAL_COLLECTIONS } from './collections';

/**
 * Read-only access to the AsyncStorage layouts earlier versions wrote. The app
 * now keeps its data in SQLite; this module exists so the first launch after
 * the upgrade can move an existing household's records across without losing
 * any of them. Nothing here ever deletes or rewrites the old values, except
 * the quarantine copies of unreadable ones, which are only ever added.
 *
 * Three shapes can be on disk: the whole document under one key (before the
 * split), one key per collection with no stamps, and one key per collection per
 * batch named by the pointer.
 */
export const LEGACY_STORAGE_KEY = 'family-expenses-local-db-v1';
const SPLIT_VERSION = 2;
/** Unreadable values are copied here before anything is touched. */
const CORRUPT_PREFIX = `${LEGACY_STORAGE_KEY}:corrupt-`;

type Stamps = Partial<Record<LocalCollection, string>>;

interface LegacyMeta {
  split?: number;
  seededProducts?: boolean;
  stamps?: Stamps;
}

const collectionKey = (collection: LocalCollection) => `${LEGACY_STORAGE_KEY}:${collection}`;
const stampedKey = (collection: LocalCollection, stamp: string) =>
  `${collectionKey(collection)}:${stamp}`;

async function quarantine(key: string, raw: string): Promise<void> {
  const suffix = key.startsWith(LEGACY_STORAGE_KEY) ? key.slice(LEGACY_STORAGE_KEY.length + 1) : key;
  const target = `${CORRUPT_PREFIX}${suffix}`;
  const keys = await AsyncStorage.getAllKeys().catch(() => [] as readonly string[]);
  if (keys.some((candidate) => candidate === target || candidate.startsWith(`${target}-`))) return;
  await AsyncStorage.setItem(target, raw).catch(() => {});
}

async function readCollections(
  stamps: Stamps | null,
): Promise<{ data: Partial<LocalData>; found: boolean; failed: LocalCollection[] }> {
  const keys = LOCAL_COLLECTIONS.map((collection) => {
    const stamp = stamps?.[collection];
    return stamp ? stampedKey(collection, stamp) : collectionKey(collection);
  });
  const values = await Promise.all(keys.map((key) => AsyncStorage.getItem(key).catch(() => null)));
  const data: Partial<LocalData> = {};
  const failed: LocalCollection[] = [];
  const corrupt: [string, string][] = [];
  let found = false;

  LOCAL_COLLECTIONS.forEach((collection, index) => {
    const stored = values[index];
    if (stored === null || stored === undefined) return;
    found = true;
    try {
      (data as Record<string, unknown>)[collection] = JSON.parse(stored);
    } catch {
      failed.push(collection);
      corrupt.push([keys[index]!, stored]);
    }
  });

  await Promise.all(corrupt.map(([key, raw]) => quarantine(key, raw)));
  return { data, found, failed };
}

export interface LegacyRead {
  /** Whatever could be read, in the old document shape (not yet normalized). */
  data: Partial<LocalData>;
  /** False only on a device that never stored anything: a genuine first run. */
  found: boolean;
  recovery: RecoveryState;
}

export async function readLegacyStore(): Promise<LegacyRead> {
  const raw = await AsyncStorage.getItem(LEGACY_STORAGE_KEY);
  const since = Date.now();
  const clean: RecoveryState = { pointerCorrupt: false, quarantined: [] };

  let parsed: (Partial<LocalData> & LegacyMeta) | null = null;
  if (raw) {
    try {
      parsed = JSON.parse(raw) as Partial<LocalData> & LegacyMeta;
    } catch {
      parsed = null;
    }
  }

  // A pointer that will not parse is not a fresh install: the collections are
  // still on disk and are recovered from their plain keys.
  if (raw && (!parsed || typeof parsed !== 'object')) {
    await quarantine(LEGACY_STORAGE_KEY, raw);
    const recovered = await readCollections(null);
    return {
      data: recovered.data,
      found: true,
      recovery: { pointerCorrupt: true, quarantined: recovered.failed, since },
    };
  }

  if (!raw) {
    const recovered = await readCollections(null);
    if (!recovered.found) return { data: {}, found: false, recovery: clean };
    return {
      data: recovered.data,
      found: true,
      recovery: { pointerCorrupt: true, quarantined: recovered.failed, since },
    };
  }

  const meta = parsed as LegacyMeta;
  if (meta.split !== SPLIT_VERSION) {
    // Whole-document store from before the split: its contents are the data.
    return { data: meta as Partial<LocalData>, found: true, recovery: clean };
  }

  const recovered = await readCollections(meta.stamps ?? null);
  return {
    data: { version: 1, seededProducts: meta.seededProducts === true, ...recovered.data },
    found: true,
    recovery: {
      pointerCorrupt: false,
      quarantined: recovered.failed,
      since: recovered.failed.length > 0 ? since : undefined,
    },
  };
}

/** Drops the quarantine copies once the user chose to start those collections fresh. */
export async function discardLegacyQuarantine(): Promise<void> {
  const keys = await AsyncStorage.getAllKeys().catch(() => [] as readonly string[]);
  const copies = keys.filter((key) => key.startsWith(CORRUPT_PREFIX));
  if (copies.length > 0) await AsyncStorage.multiRemove(copies).catch(() => {});
}
