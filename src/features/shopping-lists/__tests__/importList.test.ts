import { readLocalData } from '@/services/local/db';
import { importShoppingList } from '../repository';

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

describe('importShoppingList', () => {
  it('creates the list and its items, reusing products by normalized name', async () => {
    await readLocalData();

    const listId = await importShoppingList('local-household', 'local-user', {
      name: 'Imported list',
      description: 'From a shared file',
      status: 'active',
      items: [
        { productName: 'Zebra Beans', quantity: 2, unit: 'kg', categoryId: 'groceries' },
        { productName: 'zebra beans', quantity: 1, unit: 'kg', categoryId: 'groceries' },
        { productName: 'Milk', quantity: 1, unit: 'L', categoryId: 'dairy' },
      ],
    });

    const data = await readLocalData();
    const list = data.shoppingLists.find((entry) => entry.id === listId);
    expect(list).toMatchObject({
      name: 'Imported list',
      description: 'From a shared file',
      status: 'active',
      itemCount: 3,
      purchasedCount: 0,
      actualTotalMinor: 0,
    });

    const items = data.items.filter((entry) => entry.listId === listId);
    expect(items).toHaveLength(3);
    expect(items.every((entry) => entry.status === 'pending')).toBe(true);
    // Case-only name differences point at the same catalog product.
    expect(items[0]?.productId).toBe(items[1]?.productId);
    expect(items[2]?.productId).toBeTruthy();

    const zebraProducts = data.products.filter((entry) =>
      entry.normalizedNames.includes('zebra beans'),
    );
    expect(zebraProducts).toHaveLength(1);

    // Importing a plan must never fabricate expenses.
    expect(data.purchases).toHaveLength(0);
  });
});
