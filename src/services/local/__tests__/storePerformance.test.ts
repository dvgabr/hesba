import {
  getCollectionRevisions,
  MAX_ACTIVITY_LOGS,
  mutateLocalData,
  readLocalData,
  replaceLocalData,
} from '@/services/local/db';
import type { ActivityLog, ShoppingList } from '@/types';
import { dbCount, dbIds, failWrites } from '@/test-utils/sqlite';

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

describe('local store write scope', () => {
  it('writes only the rows a mutation changed', async () => {
    await readLocalData();
    await mutateLocalData(() => undefined, []);

    const statements: { sql: string; params: unknown[] }[] = [];
    failWrites((sql, params) => {
      statements.push({ sql, params });
      return false;
    });

    const before = { ...getCollectionRevisions() };
    const list: ShoppingList = {
      id: 'write-scope-list',
      householdId: 'local-household',
      name: 'Scope check',
      status: 'draft',
      createdBy: 'local-user',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      updatedBy: 'local-user',
      itemCount: 0,
      purchasedCount: 0,
      estimatedTotalMinor: 0,
      actualTotalMinor: 0,
    };
    await mutateLocalData((data) => {
      data.shoppingLists.push(list);
    }, ['shoppingLists']);
    failWrites(null);

    const rowWrites = statements.filter((entry) => !entry.sql.includes('kv'));
    // Exactly one record was written: the new list. The catalog, purchases and
    // activity log were not touched, and neither were the other lists.
    expect(rowWrites).toHaveLength(1);
    expect(rowWrites[0]!.sql).toContain('shoppingLists');
    expect(rowWrites[0]!.params[0]).toBe('write-scope-list');
    expect(dbIds('shoppingLists')).toContain('write-scope-list');

    const after = getCollectionRevisions();
    expect(after.shoppingLists).toBe(before.shoppingLists + 1);
    expect(after.products).toBe(before.products);
    expect(after.purchases).toBe(before.purchases);
    expect(after.activityLogs).toBe(before.activityLogs);
  });

  it('adding a record at the front of a long collection does not rewrite the others', async () => {
    const data = await readLocalData();
    const logs = (count: number): ActivityLog[] =>
      Array.from({ length: count }, (_, index) => ({
        id: `front-${index}`,
        householdId: 'local-household',
        action: 'item_added',
        entityType: 'shoppingListItem',
        entityId: `item-${index}`,
        performedBy: 'local-user',
        createdAt: Date.now() - index,
        metadata: {},
      }));
    await replaceLocalData({ ...data, activityLogs: logs(200) });

    const statements: string[] = [];
    failWrites((sql) => {
      statements.push(sql);
      return false;
    });
    await mutateLocalData((live) => {
      live.activityLogs.unshift({ ...logs(1)[0]!, id: 'newest' });
    }, ['activityLogs']);
    failWrites(null);

    expect(statements.filter((sql) => sql.includes('activityLogs'))).toHaveLength(1);
    const restored = await readLocalData();
    expect(restored.activityLogs[0]!.id).toBe('newest');
    expect(restored.activityLogs[1]!.id).toBe('front-0');
    expect(dbIds('activityLogs')[0]).toBe('newest');
  });

  it('bounds activity history on load and restore', async () => {
    const data = await readLocalData();
    const logs: ActivityLog[] = Array.from({ length: MAX_ACTIVITY_LOGS + 150 }, (_, index) => ({
      id: `log-${index}`,
      householdId: 'local-household',
      action: 'item_added',
      entityType: 'shoppingListItem',
      entityId: `item-${index}`,
      performedBy: 'local-user',
      createdAt: Date.now() - index,
      metadata: {},
    }));

    await replaceLocalData({ ...data, shoppingLists: data.shoppingLists, activityLogs: logs });

    const restored = await readLocalData();
    expect(restored.activityLogs).toHaveLength(MAX_ACTIVITY_LOGS);
    expect(restored.activityLogs[0]?.id).toBe('log-0');
    expect(dbCount('activityLogs')).toBe(MAX_ACTIVITY_LOGS);
  });
});
