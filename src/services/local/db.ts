import AsyncStorage from '@react-native-async-storage/async-storage';

import { DEFAULT_CATEGORIES, toCategory } from '@/constants/categories';
import { DEFAULT_CURRENCY } from '@/constants/config';
import { mergeSeedProducts, seedProducts } from '@/constants/products';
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
 * cache keeps reads synchronous for watchers. Every mutation is persisted once
 * and then published to subscribers, which gives the UI immediate updates.
 */
const STORAGE_KEY = 'family-expenses-local-db-v1';
export const LOCAL_HOUSEHOLD_ID = 'local-household';
export const LOCAL_USER_ID = 'local-user';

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

function emptyData(now: number): LocalData {
  return {
    version: 1,
    categories: DEFAULT_CATEGORIES.map((category) => toCategory(category, LOCAL_HOUSEHOLD_ID, now)),
    shoppingLists: [],
    items: [],
    products: seedProducts(LOCAL_HOUSEHOLD_ID, LOCAL_USER_ID, now),
    purchases: [],
    purchaseIntents: [],
    savings: [],
    dues: [],
    activityLogs: [],
    seededProducts: true,
  };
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
    activityLogs: array<ActivityLog>(value.activityLogs),
    seededProducts: true,
  };
}

function parseData(raw: string | null): LocalData {
  if (!raw) return emptyData(Date.now());
  try {
    return normalizeData(JSON.parse(raw) as Partial<LocalData>, Date.now());
  } catch {
    return emptyData(Date.now());
  }
}

let cache: LocalData | null = null;
let loading: Promise<LocalData> | null = null;
let revision = 0;
const listeners = new Set<(data: LocalData) => void>();

/**
 * Monotonic revision used by selector hooks to invalidate derived snapshots
 * lazily. It changes only when the in-memory store changes, so a screen that
 * mounts later can reuse the work done by an earlier screen.
 */
export function getLocalRevision(): number {
  return revision;
}

function load(): Promise<LocalData> {
  if (cache) return Promise.resolve(cache);
  if (loading) return loading;
  loading = AsyncStorage.getItem(STORAGE_KEY)
    .then((raw) => {
      cache = parseData(raw);
      revision += 1;
      return cache;
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}

function publish(): void {
  if (!cache) return;
  revision += 1;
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
 * Writes are coalesced: several mutations made in the same frame share one
 * serialization pass instead of blocking each one on a full AsyncStorage write.
 * The UI is published before the write starts, so screens never wait on disk.
 */
let savePromise: Promise<void> | null = null;
let saveRequested = false;

function persist(): Promise<void> {
  saveRequested = true;
  if (!savePromise) {
    savePromise = (async () => {
      try {
        while (saveRequested) {
          saveRequested = false;
          await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
        }
      } finally {
        savePromise = null;
      }
    })();
  }
  return savePromise;
}

export async function mutateLocalData<T>(mutator: (data: LocalData) => T): Promise<T> {
  const data = await load();
  const result = mutator(data);
  // Publish first: subscribers update immediately, independent of disk speed.
  publish();
  await persist();
  return result;
}

/**
 * Replaces the whole document. Used by backup restore: the new state is
 * normalized, published so every mounted screen re-reads it, then persisted.
 */
export async function replaceLocalData(next: LocalData): Promise<void> {
  cache = normalizeData(next, Date.now());
  publish();
  await persist();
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
