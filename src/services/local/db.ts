import AsyncStorage from '@react-native-async-storage/async-storage';

import { DEFAULT_CATEGORIES, toCategory } from '@/constants/categories';
import { DEFAULT_CURRENCY } from '@/constants/config';
import { mergeSeedProducts } from '@/constants/products';
import type {
  ActivityAction,
  ActivityLog,
  Category,
  Due,
  Product,
  Purchase,
  PurchaseIntent,
  SavingsAsset,
  ShoppingList,
  ShoppingListItem,
} from '@/types';

/**
 * The app is device-only. AsyncStorage is the durable store and a module-level
 * cache keeps reads synchronous for watchers.
 *
 * Performance model:
 * - the document is persisted as one key per collection, so an edit only
 *   rewrites the collections it actually changed instead of the whole document;
 * - every mutation declares which collections it touched, and selector hooks
 *   only invalidate when one of their collections changed, so an item edit no
 *   longer re-renders the expenses charts or the product catalog;
 * - activity history is capped, keeping the document size bounded over time.
 */
const STORAGE_KEY = 'family-expenses-local-db-v1';
const SPLIT_VERSION = 2;
export const LOCAL_HOUSEHOLD_ID = 'local-household';
export const LOCAL_USER_ID = 'local-user';

/** Recent-activity log entries are useful; thousands of them are dead weight. */
export const MAX_ACTIVITY_LOGS = 300;

export interface LocalData {
  version: 1;
  categories: Category[];
  shoppingLists: ShoppingList[];
  items: ShoppingListItem[];
  products: Product[];
  purchases: Purchase[];
  purchaseIntents: PurchaseIntent[];
  savings: SavingsAsset[];
  dues: Due[];
  activityLogs: ActivityLog[];
  /** Migration marker: seeded catalog products have been merged into this store. */
  seededProducts?: boolean;
}

/** The collections that are stored and invalidated independently. */
export const LOCAL_COLLECTIONS = [
  'categories',
  'shoppingLists',
  'items',
  'products',
  'purchases',
  'purchaseIntents',
  'savings',
  'dues',
  'activityLogs',
] as const;

export type LocalCollection = (typeof LOCAL_COLLECTIONS)[number];

const collectionRevisions: Record<LocalCollection, number> = {
  categories: 0,
  shoppingLists: 0,
  items: 0,
  products: 0,
  purchases: 0,
  purchaseIntents: 0,
  savings: 0,
  dues: 0,
  activityLogs: 0,
};

export function getCollectionRevisions(): Readonly<Record<LocalCollection, number>> {
  return collectionRevisions;
}

function collectionKey(collection: LocalCollection): string {
  return `${STORAGE_KEY}:${collection}`;
}

interface StoreMeta {
  version: 1;
  seededProducts: boolean;
  split: typeof SPLIT_VERSION;
}

function metaFor(data: LocalData): StoreMeta {
  return { version: 1, seededProducts: data.seededProducts === true, split: SPLIT_VERSION };
}

function array<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

const defaultCategoryById = new Map(DEFAULT_CATEGORIES.map((category) => [category.id, category]));

/** Backfills Arabic names on default categories for stores written before i18n. */
function normalizeCategories(stored: Category[], now: number): Category[] {
  if (stored.length === 0) {
    return DEFAULT_CATEGORIES.map((category) => toCategory(category, LOCAL_HOUSEHOLD_ID, now));
  }
  return stored.map((category) => {
    if (category.nameAr) return category;
    const defaults = defaultCategoryById.get(category.id);
    return defaults ? { ...category, nameAr: defaults.nameAr } : category;
  });
}

/**
 * Brings any stored or imported document up to the current shape. Used by both
 * the startup read and backup restore so a restored file is normalized exactly
 * like data written by this version of the app.
 */
function normalizeData(value: Partial<LocalData>, now: number): LocalData {
  const storedProducts = array<Product>(value.products);
  const products = value.seededProducts === true
    ? storedProducts
    : mergeSeedProducts(storedProducts, now, LOCAL_HOUSEHOLD_ID, LOCAL_USER_ID);
  return {
    version: 1,
    categories: normalizeCategories(array<Category>(value.categories), now),
    shoppingLists: array<ShoppingList>(value.shoppingLists),
    items: array<ShoppingListItem>(value.items),
    products,
    purchases: array<Purchase>(value.purchases),
    purchaseIntents: array<PurchaseIntent>(value.purchaseIntents),
    savings: array<SavingsAsset>(value.savings).map((asset) => ({
      ...asset,
      // Records saved before per-record currencies existed were all EGP.
      currency: asset.currency ?? DEFAULT_CURRENCY,
    })),
    dues: array<Due>(value.dues).map((due) => ({
      ...due,
      // Older or hand-edited records must still be safe to summarize.
      payments: Array.isArray(due.payments) ? due.payments : [],
    })),
    // Newest first, capped so the document cannot grow without bound.
    activityLogs: array<ActivityLog>(value.activityLogs).slice(0, MAX_ACTIVITY_LOGS),
    seededProducts: true,
  };
}

/**
 * Reads the split document. Installs written before the split stored the whole
 * document under one key; those are read once and rewritten in the new format.
 */
async function readStoredData(): Promise<{ data: Partial<LocalData>; migrate: boolean }> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return { data: {}, migrate: true };

  let parsed: (Partial<LocalData> & { split?: number }) | null = null;
  try {
    parsed = JSON.parse(raw) as Partial<LocalData> & { split?: number };
  } catch {
    return { data: {}, migrate: true };
  }
  if (!parsed) return { data: {}, migrate: true };

  if (parsed.split !== SPLIT_VERSION) return { data: parsed, migrate: true };

  const values = await Promise.all(
    LOCAL_COLLECTIONS.map((collection) =>
      // A single unreadable collection must not prevent the rest from loading.
      AsyncStorage.getItem(collectionKey(collection)).catch(() => null),
    ),
  );
  const data: Partial<LocalData> = {
    version: 1,
    seededProducts: parsed.seededProducts === true,
  };
  LOCAL_COLLECTIONS.forEach((collection, index) => {
    const stored = values[index];
    if (!stored) return;
    try {
      (data as Record<string, unknown>)[collection] = JSON.parse(stored);
    } catch {
      // Drop the corrupt collection; the remaining data still loads.
    }
  });
  return { data, migrate: false };
}

let cache: LocalData | null = null;
let loading: Promise<LocalData> | null = null;
let revision = 0;
const listeners = new Set<(data: LocalData) => void>();

/**
 * Monotonic revision for the whole in-memory store. It advances on load and on
 * every publish; selector hooks use the finer-grained collection revisions
 * above so unrelated screens can skip re-rendering.
 */
export function getLocalRevision(): number {
  return revision;
}

function load(): Promise<LocalData> {
  if (cache) return Promise.resolve(cache);
  if (loading) return loading;
  loading = readStoredData()
    .then(({ data, migrate }) => {
      cache = normalizeData(data, Date.now());
      publish(LOCAL_COLLECTIONS);
      // One-time rewrite so subsequent saves only touch changed collections.
      if (migrate) void requestPersist(LOCAL_COLLECTIONS).catch(() => {});
      return cache;
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}

function publish(touched: readonly LocalCollection[] = LOCAL_COLLECTIONS): void {
  if (!cache) return;
  revision += 1;
  for (const collection of touched) collectionRevisions[collection] += 1;
  const snapshot = cache;
  listeners.forEach((listener) => listener(snapshot));
}

export async function readLocalData(): Promise<LocalData> {
  return load();
}

export function peekLocalData(): LocalData | null {
  return cache;
}

export function subscribeLocalData(
  listener: (data: LocalData) => void,
  onError?: (error: unknown) => void,
): () => void {
  let active = true;
  listeners.add(listener);
  if (cache) {
    listener(cache);
  } else {
    void load().then((data) => {
      if (active) listener(data);
    }).catch((error) => {
      if (active) onError?.(error);
    });
  }
  return () => {
    active = false;
    listeners.delete(listener);
  };
}

export function watchLocalRows<T>(
  select: (data: LocalData) => readonly T[],
  listener: (rows: T[]) => void,
  onError?: (error: unknown) => void,
): () => void {
  return subscribeLocalData((data) => listener([...select(data)]), onError);
}

/**
 * Writes are coalesced per collection. Several mutations made in the same
 * frame share one serialization pass, and a collection that did not change is
 * not serialized at all. The promise resolves once the batch is durable, so
 * callers can keep reporting a truthful saving state.
 */
let pendingCollections = new Set<LocalCollection>();
let savePromise: Promise<void> | null = null;

async function runPersist(): Promise<void> {
  while (pendingCollections.size > 0) {
    const batch = [...pendingCollections];
    pendingCollections = new Set();
    const data = cache;
    if (!data) return;

    const pairs: [string, string][] = batch.map((collection) => [
      collectionKey(collection),
      JSON.stringify(data[collection]),
    ]);
    // The pointer key is tiny; writing it last keeps the split auditable.
    pairs.push([STORAGE_KEY, JSON.stringify(metaFor(data))]);

    try {
      await Promise.all(pairs.map(([key, value]) => AsyncStorage.setItem(key, value)));
    } catch (error) {
      // Keep the batch pending so the next save retries it.
      for (const collection of batch) pendingCollections.add(collection);
      throw error;
    }
  }
}

function requestPersist(collections: readonly LocalCollection[]): Promise<void> {
  for (const collection of collections) pendingCollections.add(collection);
  if (savePromise) return savePromise;

  const run = runPersist();
  savePromise = run;
  void run.then(
    () => {
      savePromise = null;
      // A mutation that arrived while the batch was in flight.
      if (pendingCollections.size > 0) void requestPersist([]);
    },
    (error) => {
      savePromise = null;
      console.warn('[local-db] Unable to save local data', error);
    },
  );
  return run;
}

export async function mutateLocalData<T>(
  mutator: (data: LocalData) => T,
  touched: readonly LocalCollection[] = LOCAL_COLLECTIONS,
): Promise<T> {
  const data = await load();
  const result = mutator(data);
  // Publish first: subscribers update immediately, independent of disk speed.
  publish(touched);
  await requestPersist(touched);
  return result;
}

/**
 * Replaces the whole document. Used by backup restore: the new state is
 * normalized, published so every mounted screen re-reads it, then persisted.
 */
export async function replaceLocalData(next: LocalData): Promise<void> {
  cache = normalizeData(next, Date.now());
  publish(LOCAL_COLLECTIONS);
  await requestPersist(LOCAL_COLLECTIONS);
}

export function logActivity(
  data: LocalData,
  action: ActivityAction,
  entityType: string,
  entityId: string,
  metadata: ActivityLog['metadata'] = {},
): void {
  data.activityLogs.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    householdId: LOCAL_HOUSEHOLD_ID,
    action,
    entityType,
    entityId,
    performedBy: LOCAL_USER_ID,
    createdAt: Date.now(),
    metadata,
  });
  if (data.activityLogs.length > MAX_ACTIVITY_LOGS) {
    data.activityLogs.length = MAX_ACTIVITY_LOGS;
  }
}

export function recalculateListTotals(
  data: LocalData,
  list: ShoppingList,
  products: readonly Product[] = data.products,
): void {
  const items = data.items.filter((item) => item.listId === list.id);
  const productById = new Map(products.map((product) => [product.id, product]));
  list.itemCount = items.length;
  list.purchasedCount = items.filter((item) => item.status === 'purchased' || item.status === 'partially_purchased').length;
  list.actualTotalMinor = items.reduce((total, item) => total + (item.actualPriceMinor ?? 0), 0);
  list.estimatedTotalMinor = items.reduce((total, item) => {
    if (item.status !== 'pending') return total;
    if (typeof item.expectedPriceMinor === 'number') return total + item.expectedPriceMinor;
    if (!item.productId) return total;
    const product = productById.get(item.productId);
    const unitPrice = product?.lastKnownPriceMinor ?? 0;
    return total + Math.round(unitPrice * item.quantity);
  }, 0);
}
