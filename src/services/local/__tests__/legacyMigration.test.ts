import {
  LOCAL_COLLECTIONS,
  mutateLocalData,
  readLocalData,
} from '@/services/local/db';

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

/** Installs from before the split stored the whole document under one key. */
describe('legacy single-key document', () => {
  it('loads an existing document and migrates it to per-collection keys', async () => {
    mockStore.set(
      DB_KEY,
      JSON.stringify({
        version: 1,
        categories: [],
        shoppingLists: [
          {
            id: 'legacy-list',
            householdId: 'local-household',
            name: 'Legacy shopping',
            status: 'active',
            createdBy: 'local-user',
            createdAt: 1,
            updatedAt: 1,
            updatedBy: 'local-user',
            itemCount: 0,
            purchasedCount: 0,
            estimatedTotalMinor: 0,
            actualTotalMinor: 0,
          },
        ],
        items: [],
        products: [],
        purchases: [],
        purchaseIntents: [],
        savings: [],
        dues: [],
        activityLogs: [],
        seededProducts: true,
      }),
    );

    const loaded = await readLocalData();
    expect(loaded.shoppingLists).toHaveLength(1);
    expect(loaded.shoppingLists[0]?.name).toBe('Legacy shopping');

    // The one-time rewrite runs in the background; the next save waits for it.
    await mutateLocalData(() => undefined, []);

    for (const collection of LOCAL_COLLECTIONS) {
      expect(mockStore.has(`${DB_KEY}:${collection}`)).toBe(true);
    }
    expect(JSON.parse(mockStore.get(DB_KEY)!)).toMatchObject({ split: 2 });
  });
});
