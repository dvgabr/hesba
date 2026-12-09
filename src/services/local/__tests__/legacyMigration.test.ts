/**
 * First launch on SQLite: data written by earlier versions (AsyncStorage) must
 * arrive complete, exactly once, and the old values must stay untouched.
 */
import { dbCount, dbIds, dbMeta, failWrites, resetSqlite } from '@/test-utils/sqlite';
const mockStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
    getAllKeys: jest.fn(async () => [...mockStore.keys()]),
    multiRemove: jest.fn(async (keys: string[]) => {
      keys.forEach((key) => mockStore.delete(key));
    }),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStore.set(key, value);
    }),
  },
}));


const DB_KEY = 'family-expenses-local-db-v1';
type DbModule = typeof import('@/services/local/db');

/** A new app process over the same device storage. */
function restart(): DbModule {
  jest.resetModules();
  failWrites(null);
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('@/services/local/db') as DbModule;
}

function list(id: string, name: string) {
  return {
    id, householdId: 'local-household', name, status: 'active', createdBy: 'local-user',
    createdAt: 1, updatedAt: 1, updatedBy: 'local-user', itemCount: 0, purchasedCount: 0,
    estimatedTotalMinor: 0, actualTotalMinor: 0,
  };
}

function item(id: string, listId: string, name: string) {
  return {
    id, householdId: 'local-household', listId, productNameSnapshot: name, quantity: 1,
    unit: 'piece', categoryId: 'groceries', status: 'pending', addedBy: 'local-user',
    addedAt: 1, updatedAt: 1, updatedBy: 'local-user', notes: 'keep me',
  };
}

const document = (extra: Record<string, unknown> = {}) => ({
  version: 1,
  categories: [],
  shoppingLists: [list('legacy-list', 'Legacy shopping')],
  items: [item('legacy-item', 'legacy-list', 'Milk')],
  products: [],
  purchases: [],
  purchaseIntents: [],
  savings: [],
  dues: [],
  activityLogs: [],
  seededProducts: true,
  ...extra,
});

beforeEach(() => {
  mockStore.clear();
  resetSqlite();
});

describe('single-key document from before the split', () => {
  it('moves every record into SQLite and leaves the old value in place', async () => {
    const raw = JSON.stringify(document());
    mockStore.set(DB_KEY, raw);

    const db = restart();
    const loaded = await db.readLocalData();
    expect(loaded.shoppingLists.map((entry) => entry.name)).toEqual(['Legacy shopping']);
    expect(loaded.items[0]!.notes).toBe('keep me');

    expect(dbIds('shoppingLists')).toEqual(['legacy-list']);
    expect(dbIds('items')).toEqual(['legacy-item']);
    expect(dbMeta('migratedFrom')).toBe('asyncstorage');
    expect(dbMeta('schema')).toBe('1');
    // Safety copy: the old data is not deleted.
    expect(mockStore.get(DB_KEY)).toBe(raw);
  });
});

describe('per-collection stamped keys', () => {
  it('migrates the batch the pointer names, not stale batches', async () => {
    mockStore.set(`${DB_KEY}:shoppingLists:old`, JSON.stringify([list('stale', 'Stale')]));
    mockStore.set(`${DB_KEY}:shoppingLists:new`, JSON.stringify([list('fresh', 'Fresh')]));
    mockStore.set(`${DB_KEY}:items`, JSON.stringify([item('i1', 'fresh', 'Rice')]));
    mockStore.set(
      DB_KEY,
      JSON.stringify({ version: 1, seededProducts: true, split: 2, stamps: { shoppingLists: 'new' } }),
    );

    const db = restart();
    const loaded = await db.readLocalData();
    expect(loaded.shoppingLists.map((entry) => entry.id)).toEqual(['fresh']);
    expect(loaded.items.map((entry) => entry.id)).toEqual(['i1']);
    expect(dbIds('shoppingLists')).toEqual(['fresh']);
  });

  it('keeps the order of every collection', async () => {
    const lists = ['c', 'a', 'b'].map((id) => list(id, id));
    mockStore.set(DB_KEY, JSON.stringify(document({ shoppingLists: lists })));
    const db = restart();
    expect((await db.readLocalData()).shoppingLists.map((entry) => entry.id)).toEqual(['c', 'a', 'b']);
    const again = restart();
    expect((await again.readLocalData()).shoppingLists.map((entry) => entry.id)).toEqual(['c', 'a', 'b']);
  });
});

describe('migration happens once', () => {
  it('does not re-import after the first launch, so later edits are never overwritten', async () => {
    mockStore.set(DB_KEY, JSON.stringify(document()));
    const first = restart();
    await first.readLocalData();
    await first.mutateLocalData((data) => {
      data.shoppingLists[0]!.name = 'Edited in SQLite';
    }, ['shoppingLists']);

    // The old value is still there and says something different.
    expect(JSON.parse(mockStore.get(DB_KEY)!).shoppingLists[0].name).toBe('Legacy shopping');

    const second = restart();
    const data = await second.readLocalData();
    expect(data.shoppingLists[0]!.name).toBe('Edited in SQLite');
  });

  it('a fresh install seeds the defaults and is marked migrated', async () => {
    const db = restart();
    const data = await db.readLocalData();
    expect(data.categories.length).toBeGreaterThan(0);
    expect(data.products.length).toBeGreaterThan(0);
    expect(dbMeta('migratedFrom')).toBe('fresh-install');
    expect(dbCount('categories')).toBe(data.categories.length);
  });
});

describe('a failure during migration', () => {
  it('commits nothing, and the next launch migrates from the untouched old data', async () => {
    mockStore.set(DB_KEY, JSON.stringify(document()));

    // Fail the very last write of the migration transaction: the marker.
    failWrites((sql) => sql.includes('INTO kv'));
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const broken = require('@/services/local/db') as DbModule;
    await expect(broken.readLocalData()).rejects.toThrow();
    failWrites(null);

    // Rolled back as a unit: no rows, no marker.
    expect(dbCount('shoppingLists')).toBe(0);
    expect(dbCount('items')).toBe(0);
    expect(dbMeta('schema')).toBeNull();

    const retry = restart();
    const data = await retry.readLocalData();
    expect(data.shoppingLists.map((entry) => entry.id)).toEqual(['legacy-list']);
    expect(data.items.map((entry) => entry.id)).toEqual(['legacy-item']);
    expect(dbMeta('schema')).toBe('1');
  });
});

describe('damaged old data', () => {
  it('an unreadable pointer is set aside and the collections are still recovered', async () => {
    mockStore.set(`${DB_KEY}:shoppingLists`, JSON.stringify([list('survivor', 'Survivor')]));
    mockStore.set(DB_KEY, '{not json');

    const db = restart();
    const data = await db.readLocalData();
    expect(data.shoppingLists.map((entry) => entry.id)).toEqual(['survivor']);
    expect(db.getRecoveryState().pointerCorrupt).toBe(true);
    const copies = [...mockStore.keys()].filter((key) => key.startsWith(`${DB_KEY}:corrupt-`));
    expect(copies).toHaveLength(1);
    expect(mockStore.get(copies[0]!)).toBe('{not json');
  });

  it('an unreadable collection is quarantined, the rest migrates, and the notice survives a restart', async () => {
    mockStore.set(`${DB_KEY}:shoppingLists`, JSON.stringify([list('ok', 'Fine')]));
    mockStore.set(`${DB_KEY}:items`, '{broken');
    mockStore.set(DB_KEY, JSON.stringify({ version: 1, seededProducts: true, split: 2 }));

    const db = restart();
    const data = await db.readLocalData();
    expect(data.items).toEqual([]);
    expect(data.shoppingLists.map((entry) => entry.id)).toEqual(['ok']);
    expect(db.getRecoveryState().quarantined).toEqual(['items']);
    expect(mockStore.get(`${DB_KEY}:items`)).toBe('{broken');
    expect([...mockStore.keys()].some((key) => key.startsWith(`${DB_KEY}:corrupt-items`))).toBe(true);

    const later = restart();
    await later.readLocalData();
    expect(later.getRecoveryState().quarantined).toEqual(['items']);

    await later.discardQuarantinedCollections();
    expect(later.getRecoveryState().quarantined).toEqual([]);
    expect([...mockStore.keys()].some((key) => key.startsWith(`${DB_KEY}:corrupt-`))).toBe(false);
    const after = restart();
    await after.readLocalData();
    expect(after.getRecoveryState().quarantined).toEqual([]);
  });
});
