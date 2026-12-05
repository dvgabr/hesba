import { readLocalData, replaceLocalData } from '@/services/local/db';
import { backupToLocalData, buildBackup } from '@/utils/backup';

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

const STORAGE_KEY = 'family-expenses-local-db-v1';

describe('backup restore', () => {
  beforeEach(() => {
    mockStore.clear();
  });

  it('replaces the whole local document and persists it', async () => {
    // Seed a fresh store first so the cache is populated.
    await readLocalData();

    const backup = buildBackup(
      {
        version: 1,
        categories: [],
        shoppingLists: [],
        items: [],
        products: [],
        purchases: [],
        purchaseIntents: [],
        savings: [],
        dues: [],
        activityLogs: [],
        seededProducts: true,
      },
      {
        displayName: 'Ahmed',
        preferences: { theme: 'dark', currency: 'EGP', language: 'ar', hideAmounts: true },
      },
    );

    await replaceLocalData(backupToLocalData(backup));

    const restored = await readLocalData();
    expect(restored.products).toEqual([]);
    expect(restored.seededProducts).toBe(true);
    // Normalization always backfills the default category list.
    expect(restored.categories.length).toBeGreaterThan(0);
    expect(mockStore.has(STORAGE_KEY)).toBe(true);
    expect(JSON.parse(mockStore.get(STORAGE_KEY)!)).toMatchObject({ seededProducts: true });
  });
});
