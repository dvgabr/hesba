/**
 * An existing store written before the catalog categories were refined must
 * receive missing default categories and the specific dairy/bakery mapping,
 * exactly once, without overwriting the user's own categories.
 */
import { DEFAULT_CATEGORIES } from '@/constants/categories';
import { dbMeta, resetSqlite } from '@/test-utils/sqlite';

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

function restart(): DbModule {
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('@/services/local/db') as DbModule;
}

const now = 1_800_000_000_000;

const oldMilk = {
  id: 'seed-milk',
  householdId: 'local-household',
  name: 'Milk',
  nameEn: 'Milk',
  nameAr: 'لبن',
  normalizedNames: ['milk', 'لبن'],
  categoryId: 'groceries',
  defaultUnit: 'L',
  createdBy: 'local-user',
  createdAt: now,
  updatedAt: now,
  isActive: true,
  purchaseCount: 0,
};

const userProduct = {
  ...oldMilk,
  id: 'user-oat-milk',
  name: 'Oat Milk',
  nameEn: undefined,
  nameAr: undefined,
  normalizedNames: ['oat milk'],
};

beforeEach(() => {
  mockStore.clear();
  resetSqlite();
});

describe('category and catalog seed upgrade', () => {
  it('adds missing default categories and refreshes old seed product categories', async () => {
    mockStore.set(
      DB_KEY,
      JSON.stringify({
        version: 1,
        seededProducts: true,
        categories: [
          {
            id: 'groceries',
            householdId: 'local-household',
            name: 'My market',
            icon: 'basket',
            color: '#2C8A6B',
            isActive: true,
            isDefault: true,
            createdAt: 1,
            updatedAt: 1,
          },
          {
            id: 'custom-category',
            householdId: 'local-household',
            name: 'Custom',
            icon: 'star',
            color: '#123456',
            isActive: true,
            isDefault: false,
            createdAt: 1,
            updatedAt: 1,
          },
        ],
        shoppingLists: [],
        items: [],
        products: [oldMilk, userProduct],
        purchases: [],
        purchaseIntents: [],
        savings: [],
        dues: [],
        zakat: [],
        activityLogs: [],
      }),
    );

    const db = restart();
    const data = await db.readLocalData();

    const categoryIds = data.categories.map((category) => category.id);
    for (const category of DEFAULT_CATEGORIES) {
      expect(categoryIds).toContain(category.id);
    }
    // A renamed default keeps its name but regains its Arabic translation.
    expect(data.categories.find((category) => category.id === 'groceries')).toMatchObject({
      name: 'My market',
      nameAr: 'سوبر ماركت',
    });
    expect(data.categories.find((category) => category.id === 'custom-category')?.name).toBe(
      'Custom',
    );
    expect(data.products.find((product) => product.id === 'seed-milk')?.categoryId).toBe('dairy');
    expect(data.products.find((product) => product.id === 'user-oat-milk')?.categoryId).toBe(
      'groceries',
    );
    expect(Number(dbMeta('seedVersion'))).toBeGreaterThanOrEqual(2);

    // Deleting a default category later must stay deleted across restarts.
    await db.mutateLocalData((current) => {
      current.categories = current.categories.filter((category) => category.id !== 'vehicles');
    }, ['categories']);
    const later = restart();
    const reloaded = await later.readLocalData();
    expect(reloaded.categories.some((category) => category.id === 'vehicles')).toBe(false);
  });
});
