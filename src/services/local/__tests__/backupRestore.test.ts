import { readLocalData, replaceLocalData } from '@/services/local/db';
import { dbCount, dbMeta } from '@/test-utils/sqlite';
import { backupToLocalData, buildBackup } from '@/utils/backup';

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
        zakat: [],
        activityLogs: [],
        seededProducts: true,
      },
      {
        displayName: 'Ahmed',
        preferences: {
          theme: 'dark',
          currency: 'EGP',
          language: 'ar',
          hideAmounts: true,
          liveRates: true,
          appLock: false,
          reminders: false,
          homeShowSavings: true,
          homeShowZakat: true,
          homeShowTrend: true,
          homeShowCategory: true,
          homeShowDues: true,
        },
      },
    );

    await replaceLocalData(backupToLocalData(backup));

    const restored = await readLocalData();
    expect(restored.products).toEqual([]);
    expect(restored.seededProducts).toBe(true);
    // Normalization always backfills the default category list.
    expect(restored.categories.length).toBeGreaterThan(0);
    // The restore is in the database, not only in memory.
    expect(dbCount('products')).toBe(0);
    expect(dbCount('categories')).toBe(restored.categories.length);
    expect(dbMeta('seededProducts')).toBe('1');
  });
});
