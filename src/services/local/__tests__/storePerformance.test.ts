import {
  getCollectionRevisions,
  LOCAL_COLLECTIONS,
  MAX_ACTIVITY_LOGS,
  mutateLocalData,
  readLocalData,
  replaceLocalData,
} from '@/services/local/db';
import type { ActivityLog, ShoppingList } from '@/types';

const mockStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStore.set(key, value);
    }),
  },
}));

const DB_KEY = 'family-expenses-local-db-v1';

describe('local store write scope', () => {
  it('persists only the collections a mutation touched', async () => {
    const seeded = await readLocalData();
    // Wait for the one-time migration write of the seeded document, then start
    // from an empty key set so only the next mutation is observed.
    await mutateLocalData(() => undefined, []);
    mockStore.clear();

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

    expect(mockStore.has(`${DB_KEY}:shoppingLists`)).toBe(true);
    // The catalog, purchase history and activity log were not rewritten.
    expect(mockStore.has(`${DB_KEY}:products`)).toBe(false);
    expect(mockStore.has(`${DB_KEY}:purchases`)).toBe(false);
    expect(mockStore.has(`${DB_KEY}:activityLogs`)).toBe(false);
    // The pointer document still identifies the current format.
    expect(JSON.parse(mockStore.get(DB_KEY)!)).toMatchObject({
      split: 2,
      seededProducts: true,
    });

    expect(seeded.shoppingLists).toHaveLength(1);
    const after = getCollectionRevisions();
    expect(after.shoppingLists).toBe(before.shoppingLists + 1);
    expect(after.products).toBe(before.products);
    expect(after.purchases).toBe(before.purchases);
    expect(after.activityLogs).toBe(before.activityLogs);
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

    // Every collection still round-trips through the split document.
    await replaceLocalData({
      ...data,
      shoppingLists: data.shoppingLists,
      activityLogs: logs,
    });

    const restored = await readLocalData();
    expect(restored.activityLogs).toHaveLength(MAX_ACTIVITY_LOGS);
    expect(restored.activityLogs[0]?.id).toBe('log-0');
    for (const collection of LOCAL_COLLECTIONS) {
      expect(mockStore.has(`${DB_KEY}:${collection}`)).toBe(true);
    }
  });
});
