import { DEFAULT_CATEGORIES } from '@/constants/categories';
import { createPurchaseIntent } from '@/features/purchases/repository';
import { createProduct } from '@/features/products/repository';
import { readLocalData } from '@/services/local/db';
import { addListItem, createShoppingList, selectShoppingLists } from '../repository';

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

const H = 'local';
const U = 'local-user';
const category = DEFAULT_CATEGORIES[0]!;

let counter = 0;

async function listWithThreeBoughtItems() {
  await readLocalData();
  counter += 1;
  const name = `Rice ${counter}`;
  const listId = await createShoppingList(H, U, {
    name: `Weekly ${counter}`,
    description: undefined,
    shoppingDate: undefined,
    status: 'active',
  });
  const { productId } = await createProduct(H, U, {
    name,
    categoryId: category.id,
    defaultUnit: 'kg',
    customUnit: undefined,
  });

  for (let index = 0; index < 3; index += 1) {
    const itemId = await addListItem(H, listId, U, {
      productId,
      productNameSnapshot: name,
      quantity: 1,
      unit: 'kg',
      customUnit: undefined,
      categoryId: category.id,
      notes: undefined,
    });
    const item = (await readLocalData()).items.find((row) => row.id === itemId)!;
    await createPurchaseIntent(H, U, {
      listId,
      item,
      values: {
        outcome: 'purchased',
        quantity: 1,
        unitPrice: 5_000,
        totalPrice: 5_000,
        storeName: undefined,
        notes: undefined,
      },
    });
  }

  return listId;
}

describe('the shopping-list projection used by the home screen', () => {
  it('reflects purchases made on the list screen', async () => {
    const listId = await listWithThreeBoughtItems();
    const data = await readLocalData();
    const projected = selectShoppingLists(data, 'active').find((list) => list.id === listId)!;

    expect(projected).toMatchObject({
      itemCount: 3,
      purchasedCount: 3,
      actualTotalMinor: 15_000,
      estimatedTotalMinor: 0,
    });
  });

  it('returns copies so a memoized card sees the updated totals', async () => {
    const listId = await listWithThreeBoughtItems();
    const data = await readLocalData();
    const stored = data.shoppingLists.find((list) => list.id === listId)!;
    const projected = selectShoppingLists(data, 'active').find((list) => list.id === listId)!;

    // Same content, new identity: React.memo compares the prop reference and
    // would otherwise skip re-rendering a card whose row changed in place.
    expect(projected).toEqual(stored);
    expect(projected).not.toBe(stored);
  });

  it('gives a changed list a new identity on the next projection', async () => {
    const listId = await listWithThreeBoughtItems();
    const data = await readLocalData();
    const before = selectShoppingLists(data, 'active').find((list) => list.id === listId)!;

    // Simulates the store's in-place update path (`recalculateListTotals`).
    const stored = data.shoppingLists.find((list) => list.id === listId)!;
    stored.purchasedCount = 1;
    stored.updatedAt += 1;
    const after = selectShoppingLists(data, 'active').find((list) => list.id === listId)!;

    expect(after).not.toBe(before);
    expect(after.purchasedCount).toBe(1);
  });
});
