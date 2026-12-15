/**
 * Atomicity and recovery of the SQLite store: a failed save puts memory back
 * to what is on disk, a refused mutation leaves nothing half-applied, an
 * unreadable row is never overwritten.
 */
import { dbCount, dbIds, dbRows, failWrites, resetSqlite } from '@/test-utils/sqlite';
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


type DbModule = typeof import('@/services/local/db');

function restart(): DbModule {
  jest.resetModules();
  failWrites(null);
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('@/services/local/db') as DbModule;
}

function newList(id: string, name: string) {
  return {
    id, householdId: 'local-household', name, status: 'active' as const, createdBy: 'local-user',
    createdAt: 1, updatedAt: 1, updatedBy: 'local-user', itemCount: 0, purchasedCount: 0,
    estimatedTotalMinor: 0, actualTotalMinor: 0,
  };
}

function newItem(id: string, listId: string) {
  return {
    id, householdId: 'local-household', listId, productNameSnapshot: 'Milk', quantity: 1,
    unit: 'piece' as const, categoryId: 'groceries', status: 'pending' as const,
    addedBy: 'local-user', addedAt: 1, updatedAt: 1, updatedBy: 'local-user',
  };
}

async function started(): Promise<DbModule> {
  mockStore.clear();
  resetSqlite();
  const db = restart();
  await db.mutateLocalData((data) => {
    data.shoppingLists.push(newList('list-1', 'Weekly shop'));
  }, ['shoppingLists']);
  return db;
}

describe('a failed save', () => {
  it('writes nothing, rejects, and restores memory to what is saved', async () => {
    const db = await started();
    const rowsBefore = dbRows('shoppingLists');

    // Fail the write. Rows of one collection travel in a single statement, so
    // this refuses the whole collection; nothing may land and memory must go
    // back to what is on disk.
    let writes = 0;
    failWrites((sql) => sql.includes('shoppingLists') && (writes += 1) === 1);
    await expect(
      db.mutateLocalData((data) => {
        data.shoppingLists[0]!.name = 'Should not land';
        data.shoppingLists.push(newList('list-2', 'Also not saved'));
        data.shoppingLists.push(newList('list-3', 'Not saved either'));
      }, ['shoppingLists']),
    ).rejects.toThrow();
    failWrites(null);

    expect(dbRows('shoppingLists')).toEqual(rowsBefore);
    const data = await db.readLocalData();
    expect(data.shoppingLists.map((entry) => entry.name)).toEqual(['Weekly shop']);

    // And the store is usable straight away.
    await db.mutateLocalData((live) => {
      live.shoppingLists[0]!.name = 'Works again';
    }, ['shoppingLists']);
    expect(dbIds('shoppingLists')).toEqual(['list-1']);
    const reopened = restart();
    expect((await reopened.readLocalData()).shoppingLists[0]!.name).toBe('Works again');
  });

  it('a failed backup restore leaves the previous data in place', async () => {
    const db = await started();
    const before = await db.readLocalData();
    failWrites((sql) => sql.includes('INTO kv'));
    await expect(
      db.replaceLocalData({ ...before, shoppingLists: [newList('other', 'Restored')] }),
    ).rejects.toThrow();
    failWrites(null);
    expect(dbIds('shoppingLists')).toEqual(['list-1']);
    expect((await db.readLocalData()).shoppingLists.map((entry) => entry.id)).toEqual(['list-1']);
  });

  it('two changes in one save are applied together or not at all', async () => {
    const db = await started();
    failWrites((sql) => sql.includes('INSERT OR REPLACE INTO items'));
    await expect(
      db.mutateLocalData((data) => {
        data.shoppingLists[0]!.name = 'Renamed';
        data.items.push(newItem('item-1', 'list-1'));
      }, ['shoppingLists', 'items']),
    ).rejects.toThrow();
    failWrites(null);
    expect(dbRows('shoppingLists')).toHaveLength(1);
    expect(dbCount('items')).toBe(0);
    expect(JSON.parse(dbRows('shoppingLists')[0]!.json as string).name).toBe('Weekly shop');
  });
});

describe('a mutation that throws part-way', () => {
  it('is undone in memory and nothing is saved', async () => {
    const db = await started();
    await expect(
      db.mutateLocalData((data) => {
        data.shoppingLists[0]!.name = 'Half done';
        data.items.push(newItem('item-x', 'list-1'));
        throw new Error('refused');
      }, ['shoppingLists', 'items']),
    ).rejects.toThrow('refused');

    const data = await db.readLocalData();
    expect(data.shoppingLists[0]!.name).toBe('Weekly shop');
    expect(data.items).toHaveLength(0);
    expect(dbCount('items')).toBe(0);
  });

  it('a refusal before any change does not publish an update', async () => {
    const db = await started();
    const before = { ...db.getCollectionRevisions() };
    await expect(
      db.mutateLocalData(() => {
        throw new Error('nope');
      }, ['shoppingLists']),
    ).rejects.toThrow('nope');
    expect(db.getCollectionRevisions().shoppingLists).toBe(before.shoppingLists);
  });
});

describe('an unreadable row in the database', () => {
  it('is not loaded, never overwritten by later saves, and can be discarded', async () => {
    await started();
    // Damage one row on disk.
    const raw = (globalThis as any).__hesbaSqlite.get('hesba.db');
    raw.prepare("INSERT INTO shoppingLists (rid, ord, json) VALUES ('broken-row', 5, '{oops')").run();

    const db = restart();
    const data = await db.readLocalData();
    expect(data.shoppingLists.map((entry) => entry.id)).toEqual(['list-1']);
    expect(db.getRecoveryState().quarantined).toEqual(['shoppingLists']);

    await db.mutateLocalData((live) => {
      live.shoppingLists[0]!.name = 'Edited';
    }, ['shoppingLists']);
    const rows = dbRows('shoppingLists');
    expect(rows.map((row) => row.rid)).toContain('broken-row');
    expect(rows.find((row) => row.rid === 'broken-row')!.json).toBe('{oops');

    await db.discardQuarantinedCollections();
    expect(dbRows('shoppingLists').map((row) => row.rid)).not.toContain('broken-row');
    expect(db.getRecoveryState().quarantined).toEqual([]);
  });
});

describe('records survive a restart', () => {
  it('keeps order, nested values and undefined fields correctly', async () => {
    const db = await started();
    await db.mutateLocalData((data) => {
      data.shoppingLists.unshift(newList('list-0', 'Newest'));
      data.dues.push({
        id: 'due-1', householdId: 'local-household', type: 'payable', person: 'Ahmed',
        amountMinor: 100, category: 'debt', payments: [{ id: 'p1', amountMinor: 50, paidAt: 5, createdAt: 5 }],
        createdBy: 'local-user', updatedBy: 'local-user', createdAt: 1, updatedAt: 1,
      });
    }, ['shoppingLists', 'dues']);
    const again = restart();
    const data = await again.readLocalData();
    expect(data.shoppingLists.map((entry) => entry.id)).toEqual(['list-0', 'list-1']);
    expect(data.dues[0]!.payments[0]!.amountMinor).toBe(50);
  });

  it('keeps both rows when a damaged file repeats an id', async () => {
    const db = await started();
    await db.mutateLocalData((data) => {
      data.shoppingLists.push(newList('list-1', 'Duplicate id'));
    }, ['shoppingLists']);
    const again = restart();
    const data = await again.readLocalData();
    expect(data.shoppingLists.map((entry) => entry.name)).toEqual(['Weekly shop', 'Duplicate id']);
  });
});

describe('restore', () => {
  it('recomputes list totals instead of trusting the file', async () => {
    const db = await started();
    const data = await db.readLocalData();
    await db.replaceLocalData({
      ...data,
      items: [{ ...newItem('item-a', 'list-1'), quantity: 2, expectedPriceMinor: 1500 }],
      shoppingLists: [{ ...data.shoppingLists[0]!, itemCount: 99, estimatedTotalMinor: 999999 }],
    });
    const restored = await db.readLocalData();
    expect(restored.shoppingLists[0]!.itemCount).toBe(1);
    expect(restored.shoppingLists[0]!.estimatedTotalMinor).toBe(1500);
    const reopened = restart();
    expect((await reopened.readLocalData()).shoppingLists[0]!.estimatedTotalMinor).toBe(1500);
  });

  it('drops a due date that is not a real calendar day', async () => {
    const db = await started();
    const data = await db.readLocalData();
    await db.replaceLocalData({
      ...data,
      dues: [{
        id: 'due-1', householdId: 'local-household', type: 'payable', person: 'Hardware store',
        amountMinor: 5000, category: 'other', dueDate: '2026-02-31', payments: [],
        createdBy: 'local-user', createdAt: 1, updatedAt: 1, updatedBy: 'local-user',
      }],
    });
    expect((await db.readLocalData()).dues[0]!.dueDate).toBeUndefined();
  });

  it('a large restore replaces the old rows completely', async () => {
    const db = await started();
    const data = await db.readLocalData();
    const many = Array.from({ length: 400 }, (_, index) => newList(`bulk-${index}`, `Bulk ${index}`));
    await db.replaceLocalData({ ...data, shoppingLists: many });
    expect(dbCount('shoppingLists')).toBe(400);
    await db.replaceLocalData({ ...data, shoppingLists: [newList('only', 'Only')] });
    expect(dbIds('shoppingLists')).toEqual(['only']);
  });
});
