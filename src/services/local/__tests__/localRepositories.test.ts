import { dbCount } from '@/test-utils/sqlite';
import { DEFAULT_CATEGORIES } from '@/constants/categories';
import { createProduct, toggleProductFavorite } from '@/features/products/repository';
import { createPurchaseIntent } from '@/features/purchases/repository';
import { addListItem, createShoppingList } from '@/features/shopping-lists/repository';
import { readLocalData } from '@/services/local/db';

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

describe('local-only repositories', () => {
  beforeEach(() => {
    mockStore.clear();
  });

  it('persists data and finalizes a purchase exactly once', async () => {
    const first = await readLocalData();
    expect(first.categories).toHaveLength(DEFAULT_CATEGORIES.length);
    expect(first.products.length).toBeGreaterThan(0);

    const listId = await createShoppingList('local', 'local-user', {
      name: 'Weekly shopping',
      description: undefined,
      shoppingDate: undefined,
      status: 'active',
    });
    const { productId, created } = await createProduct('local', 'local-user', {
      name: 'Bulgur',
      categoryId: 'groceries',
      defaultUnit: 'kg',
      customUnit: undefined,
    });
    expect(created).toBe(true);
    const itemId = await addListItem('local', listId, 'local-user', {
      productId,
      productNameSnapshot: 'Rice',
      quantity: 2,
      unit: 'kg',
      customUnit: undefined,
      categoryId: 'groceries',
      notes: undefined,
    });

    const afterWrite = await readLocalData();
    expect(afterWrite.shoppingLists[0]?.itemCount).toBe(1);
    expect(afterWrite.items[0]?.id).toBe(itemId);
    expect(dbCount('shoppingLists') + dbCount('savings')).toBeGreaterThan(0);

    const item = afterWrite.items[0]!;
    const values = {
      outcome: 'purchased' as const,
      quantity: 2,
      unitPrice: 625,
      totalPrice: 1250,
      storeName: undefined,
      notes: undefined,
    };
    await createPurchaseIntent('local', 'local-user', { listId, item, values });
    await createPurchaseIntent('local', 'local-user', { listId, item, values });

    const final = await readLocalData();
    expect(final.purchases).toHaveLength(1);
    expect(final.purchases[0]?.id).toBe(`item_${itemId}`);
    expect(final.purchases[0]?.unitPriceMinor).toBe(625);
    expect(final.purchases[0]?.totalPriceMinor).toBe(1250);
    expect(final.shoppingLists[0]?.actualTotalMinor).toBe(1250);
    expect(final.shoppingLists[0]?.purchasedCount).toBe(1);
    expect(final.items[0]?.status).toBe('purchased');
    expect(final.items[0]?.actualUnitPriceMinor).toBe(625);
    const product = final.products.find((entry) => entry.id === productId);
    expect(product?.lastKnownPriceMinor).toBe(625);
    expect(product?.purchaseCount).toBe(1);
    // The retry is a no-op now: the guards and the idempotency check run before
    // anything is recorded, so a second attempt leaves no second intent.
    expect(final.purchaseIntents).toHaveLength(1);
  });

  it('persists favorite products across reads', async () => {
    const { productId } = await createProduct('local', 'local-user', {
      name: 'Favorite test product',
      categoryId: 'groceries',
      defaultUnit: 'piece',
      customUnit: undefined,
    });

    await expect(toggleProductFavorite('local', productId)).resolves.toBe(true);
    const afterFavorite = await readLocalData();
    expect(afterFavorite.products.find((entry) => entry.id === productId)?.isFavorite).toBe(true);

    await expect(toggleProductFavorite('local', productId)).resolves.toBe(false);
    const afterRemoval = await readLocalData();
    expect(afterRemoval.products.find((entry) => entry.id === productId)?.isFavorite).toBe(false);
  });

  it('stores bilingual names and reuses a product by either name', async () => {
    const created = await createProduct('local', 'local-user', {
      name: undefined,
      nameEn: 'Freekeh',
      nameAr: 'فريكة',
      categoryId: 'groceries',
      defaultUnit: 'kg',
      customUnit: undefined,
    });
    expect(created.created).toBe(true);

    const data = await readLocalData();
    const product = data.products.find((entry) => entry.id === created.productId);
    expect(product?.nameEn).toBe('Freekeh');
    expect(product?.nameAr).toBe('فريكة');
    expect(product?.normalizedNames).toEqual(expect.arrayContaining(['freekeh', 'فريكه']));

    const byArabic = await createProduct('local', 'local-user', {
      name: 'فريكة',
      categoryId: 'groceries',
      defaultUnit: 'kg',
      customUnit: undefined,
    });
    expect(byArabic).toEqual({ productId: created.productId, created: false });
  });
});
