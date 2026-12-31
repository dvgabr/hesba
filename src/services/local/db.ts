import { DEFAULT_CATEGORIES, mergeDefaultCategories, toCategory } from '@/constants/categories';
import { isValidIsoDate } from '@/utils/dates';
import { DEFAULT_CURRENCY } from '@/constants/config';
import { mergeSeedProducts, refreshSeedProductCategories } from '@/constants/products';
import { normalizeZakatState } from '@/features/zakat/calculations/policies';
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
  ZakatState,
} from '@/types';
import { LOCAL_COLLECTIONS, type LocalCollection } from './collections';
import { discardLegacyQuarantine, readLegacyStore } from './legacyStore';
import { SqliteStore, type Rows } from './sqliteStore';

export { LOCAL_COLLECTIONS };
export type { LocalCollection };

/**
 * The app is device-only. SQLite (expo-sqlite) is the durable store and a
 * module-level cache keeps reads synchronous for watchers.
 *
 * Performance and safety model:
 * - every save is one SQLite transaction that writes only the rows that
 *   changed, so a crash or a full disk leaves the old state or the new one;
 * - if a save fails, the in-memory state is put back to what is on disk and
 *   the caller gets the error, so the screen never shows data that is not saved;
 * - every mutation declares which collections it touched, and selector hooks
 *   only invalidate when one of their collections changed;
 * - a mutation that throws part-way is undone in memory, so a refused change
 *   leaves nothing half-applied;
 * - activity history is capped, keeping the database size bounded over time.
 *
 * Data written by earlier versions lives in AsyncStorage; `legacyStore.ts`
 * reads it on the first launch and everything is moved into SQLite in one
 * transaction. The old values are left in place as a safety copy.
 */

export const LOCAL_HOUSEHOLD_ID = 'local-household';
export const LOCAL_USER_ID = 'local-user';

/**
 * Bumped when the bundled categories or seeded product categories change, so
 * an existing device receives the missing defaults once without bringing back
 * a category the user deleted afterwards.
 */
const SEED_VERSION = 2;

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
  /** One row holds the whole Zakat feature; see `ZakatState`. */
  zakat: ZakatState[];
  activityLogs: ActivityLog[];
  /** Migration marker: seeded catalog products have been merged into this store. */
  seededProducts?: boolean;
  /** Version of the bundled category/catalog seed already applied. */
  seedVersion?: number;
}


const collectionRevisions: Record<LocalCollection, number> = {
  categories: 0,
  shoppingLists: 0,
  items: 0,
  products: 0,
  purchases: 0,
  purchaseIntents: 0,
  savings: 0,
  dues: 0,
  zakat: 0,
  activityLogs: 0,
};

export function getCollectionRevisions(): Readonly<Record<LocalCollection, number>> {
  return collectionRevisions;
}

/** What the loader could not read, so the UI can say so instead of guessing. */
export interface RecoveryState {
  /** The old pointer key was unreadable and has been set aside. */
  pointerCorrupt: boolean;
  /** Collections with a value or row that could not be parsed. Those rows are never overwritten. */
  quarantined: LocalCollection[];
  since?: number;
}

let recovery: RecoveryState = { pointerCorrupt: false, quarantined: [] };

export function getRecoveryState(): RecoveryState {
  return recovery;
}


function array<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

const defaultCategoryById = new Map(DEFAULT_CATEGORIES.map((category) => [category.id, category]));

/** Backfills Arabic names on default categories for stores written before i18n. */
function normalizeCategories(stored: Category[], now: number, mergeMissing: boolean): Category[] {
  if (stored.length === 0) {
    return DEFAULT_CATEGORIES.map((category) => toCategory(category, LOCAL_HOUSEHOLD_ID, now));
  }
  if (mergeMissing) {
    return mergeDefaultCategories(stored, LOCAL_HOUSEHOLD_ID, now);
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
  const seededVersion = typeof value.seedVersion === 'number' ? value.seedVersion : 0;
  const needsSeedRefresh = seededVersion < SEED_VERSION;
  const storedProducts = array<Product>(value.products);
  const products = value.seededProducts === true
    ? needsSeedRefresh
      ? refreshSeedProductCategories(storedProducts, now)
      : storedProducts
    : mergeSeedProducts(storedProducts, now, LOCAL_HOUSEHOLD_ID, LOCAL_USER_ID);
  return {
    version: 1,
    seedVersion: SEED_VERSION,
    categories: normalizeCategories(array<Category>(value.categories), now, needsSeedRefresh),
    shoppingLists: array<ShoppingList>(value.shoppingLists).map((list) => ({
      ...list,
      // A date that is not a real calendar day is dropped here so no screen has
      // to defend against it.
      shoppingDate: isValidIsoDate(list.shoppingDate) ? list.shoppingDate : undefined,
    })),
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
      dueDate: isValidIsoDate(due.dueDate) ? due.dueDate : undefined,
      // Older or hand-edited records must still be safe to summarize.
      payments: Array.isArray(due.payments) ? due.payments : [],
    })),
    // Zakat is stored as a single document so a confirmed cycle, its payments
    // and the audit trail are always written in one transaction.
    zakat: (() => {
      const rows = array<ZakatState>(value.zakat);
      return rows.length > 0 ? [normalizeZakatState(rows[0], now)] : [];
    })(),
    // Newest first, capped so the document cannot grow without bound.
    activityLogs: array<ActivityLog>(value.activityLogs).slice(0, MAX_ACTIVITY_LOGS),
    seededProducts: true,
  };
}

let store: SqliteStore | null = null;
let unreadableRows: Partial<Record<LocalCollection, string[]>> = {};

async function openStore(): Promise<SqliteStore> {
  store ??= await SqliteStore.open();
  return store;
}

function parseRecovery(raw: string | null): RecoveryState {
  if (!raw) return { pointerCorrupt: false, quarantined: [] };
  try {
    const value = JSON.parse(raw) as Partial<RecoveryState>;
    return {
      pointerCorrupt: value.pointerCorrupt === true,
      quarantined: Array.isArray(value.quarantined) ? value.quarantined : [],
      since: typeof value.since === 'number' ? value.since : undefined,
    };
  } catch {
    return { pointerCorrupt: false, quarantined: [] };
  }
}

function rowsOf(data: LocalData): Rows {
  return Object.fromEntries(LOCAL_COLLECTIONS.map((collection) => [collection, data[collection]])) as Rows;
}

/** Small facts saved in the same transaction as the rows they describe. */
function metaWriter(data: LocalData, extraMeta: Record<string, string> = {}) {
  return async (txn: { runAsync: (sql: string, params: (string | number)[]) => Promise<unknown> }) => {
    const entries: Record<string, string> = {
      schema: '1',
      seededProducts: data.seededProducts === true ? '1' : '0',
      seedVersion: String(data.seedVersion ?? SEED_VERSION),
      recovery: JSON.stringify(recovery),
      ...extraMeta,
    };
    for (const [key, value] of Object.entries(entries)) {
      await txn.runAsync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', [key, value]);
    }
  };
}

/**
 * First launch on SQLite. The old AsyncStorage layouts are read, brought to the
 * current shape and written in one transaction together with the "migrated"
 * marker, and the row counts are checked before the transaction commits. If
 * anything fails, nothing is committed and the next launch starts again from
 * the untouched old data.
 */
async function migrateIntoSqlite(target: SqliteStore): Promise<LocalData> {
  const legacy = await readLegacyStore();
  const data = normalizeData(legacy.data, Date.now());
  recovery = legacy.recovery;
  const write = metaWriter(data, {
    migratedFrom: legacy.found ? 'asyncstorage' : 'fresh-install',
    migratedAt: String(Date.now()),
  });
  await target.save(LOCAL_COLLECTIONS, rowsOf(data), async (txn) => {
    for (const collection of LOCAL_COLLECTIONS) {
      const row = await txn.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${collection}`);
      if ((row?.n ?? -1) !== data[collection].length) {
        throw new Error(`Migration check failed for ${collection}`);
      }
    }
    await write(txn);
  });
  unreadableRows = {};
  return data;
}

async function loadFromDisk(): Promise<LocalData> {
  const target = await openStore();
  if (!(await target.hasSchema())) return migrateIntoSqlite(target);

  const { rows, unreadable } = await target.loadAll();
  unreadableRows = unreadable;
  const saved = parseRecovery(await target.getMeta('recovery'));
  const damaged = LOCAL_COLLECTIONS.filter((collection) => (unreadable[collection]?.length ?? 0) > 0);
  recovery = {
    pointerCorrupt: saved.pointerCorrupt,
    quarantined: [...new Set([...saved.quarantined, ...damaged])],
    since: saved.since ?? (damaged.length > 0 ? Date.now() : undefined),
  };
  const seeded = (await target.getMeta('seededProducts')) === '1';
  const storedSeedVersion = Number(await target.getMeta('seedVersion'));
  return normalizeData(
    {
      version: 1,
      seededProducts: seeded,
      seedVersion: Number.isFinite(storedSeedVersion) ? storedSeedVersion : 0,
      ...rows,
    } as Partial<LocalData>,
    Date.now(),
  );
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
  loading = loadFromDisk()
    .then((data) => {
      cache = data;
      publish(LOCAL_COLLECTIONS);
      // Normalization may have changed rows (backfilled names, dropped bad
      // dates); write the difference once. A no-op when nothing changed.
      void requestPersist(LOCAL_COLLECTIONS).catch(() => {});
      return data;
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
 * Writes are coalesced. Several mutations made in the same frame share one
 * transaction, and a collection whose rows did not change writes nothing. The
 * promise resolves once the batch is committed, so callers can keep reporting
 * a truthful saving state.
 *
 * If the transaction fails, nothing was written, and the in-memory state is
 * reloaded from disk: what the screens show is always what is saved.
 */
let pendingCollections = new Set<LocalCollection>();
let savePromise: Promise<void> | null = null;

/** Puts memory back to what is on disk after a failed save. */
async function rollbackToDisk(failed: readonly LocalCollection[]): Promise<void> {
  try {
    cache = await loadFromDisk();
    publish(LOCAL_COLLECTIONS);
  } catch {
    // Disk unreadable too: keep what is in memory and retry on the next save.
    for (const collection of failed) pendingCollections.add(collection);
  }
}

async function runPersist(): Promise<void> {
  while (pendingCollections.size > 0) {
    const batch = [...pendingCollections];
    pendingCollections = new Set();
    const data = cache;
    if (!data) return;
    try {
      const target = await openStore();
      await target.save(batch, rowsOf(data), metaWriter(data));
    } catch (error) {
      pendingCollections = new Set();
      await rollbackToDisk(batch);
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

/**
 * Runs `mutator` against the in-memory store and saves the collections it
 * declared. If the mutator throws after changing something, those collections
 * are put back, so a refused change never leaves a half-applied record behind.
 */
export async function mutateLocalData<T>(
  mutator: (data: LocalData) => T,
  touched: readonly LocalCollection[] = LOCAL_COLLECTIONS,
): Promise<T> {
  const data = await load();
  const before = touched.map((collection) => JSON.stringify(data[collection]));
  let result: T;
  try {
    result = mutator(data);
  } catch (error) {
    const changed: LocalCollection[] = [];
    touched.forEach((collection, index) => {
      if (JSON.stringify(data[collection]) !== before[index]) {
        (data as unknown as Record<string, unknown>)[collection] = JSON.parse(before[index]!);
        changed.push(collection);
      }
    });
    if (changed.length > 0) publish(changed);
    throw error;
  }
  // Publish first: subscribers update immediately, independent of disk speed.
  publish(touched);
  await requestPersist(touched);
  return result;
}

/**
 * Replaces the whole document. Used by backup restore: the new state is
 * normalized, published so every mounted screen re-reads it, then saved in one
 * transaction. If the save fails the previous data comes back.
 */
export async function replaceLocalData(next: LocalData): Promise<void> {
  await load();
  const normalized = normalizeData(next, Date.now());
  // Totals in a backup are a snapshot from whenever it was written. Recompute
  // them the same way a mutation does, so a restore cannot show stale money.
  for (const list of normalized.shoppingLists) recalculateListTotals(normalized, list);
  cache = normalized;
  // A restore is the user replacing the store on purpose: the quarantine ends.
  recovery = { pointerCorrupt: false, quarantined: [] };
  publish(LOCAL_COLLECTIONS);
  await requestPersist(LOCAL_COLLECTIONS);
}

/**
 * Drops the unreadable rows and the quarantined AsyncStorage copies and lets
 * those collections be written again. Called from the recovery notice when the
 * user chooses to start those collections fresh instead of restoring a backup.
 */
export async function discardQuarantinedCollections(): Promise<void> {
  await load();
  const target = await openStore();
  for (const collection of LOCAL_COLLECTIONS) {
    await target.deleteRows(collection, unreadableRows[collection] ?? []);
  }
  unreadableRows = {};
  await discardLegacyQuarantine();
  recovery = { pointerCorrupt: false, quarantined: [] };
  await target.setMeta('recovery', JSON.stringify(recovery));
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
  // One pass over the items, and the product lookup is only built if a pending
  // item actually needs a catalogue price (most lists never do).
  let productById: Map<string, Product> | null = null;
  let itemCount = 0;
  let purchasedCount = 0;
  let actualTotalMinor = 0;
  let estimatedTotalMinor = 0;
  for (const item of data.items) {
    if (item.listId !== list.id) continue;
    itemCount += 1;
    if (item.status === 'purchased' || item.status === 'partially_purchased') purchasedCount += 1;
    actualTotalMinor += item.actualPriceMinor ?? 0;
    if (item.status !== 'pending') continue;
    if (typeof item.expectedPriceMinor === 'number') {
      estimatedTotalMinor += item.expectedPriceMinor;
      continue;
    }
    if (!item.productId) continue;
    productById ??= new Map(products.map((product) => [product.id, product]));
    const unitPrice = productById.get(item.productId)?.lastKnownPriceMinor ?? 0;
    estimatedTotalMinor += Math.round(unitPrice * item.quantity);
  }
  list.itemCount = itemCount;
  list.purchasedCount = purchasedCount;
  list.actualTotalMinor = actualTotalMinor;
  list.estimatedTotalMinor = estimatedTotalMinor;
}
