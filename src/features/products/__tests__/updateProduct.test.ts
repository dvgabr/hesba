import { DEFAULT_CATEGORIES } from '@/constants/categories';
import { createProduct, updateProduct } from '@/features/products/repository';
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

const HOUSEHOLD = 'local';
const USER = 'local-user';
const [firstCategory, secondCategory] = DEFAULT_CATEGORIES;

async function seedProductWithHistory() {
  const listId = await createShoppingList(HOUSEHOLD, USER, {
    name: 'Weekly shopping',
    description: undefined,
    shoppingDate: undefined,
    status: 'active',
  });
  const { productId } = await createProduct(HOUSEHOLD, USER, {
    name: 'Rice',
    categoryId: firstCategory!.id,
    defaultUnit: 'kg',
    customUnit: undefined,
  });
  const itemId = await addListItem(HOUSEHOLD, listId, USER, {
    productId,
    productNameSnapshot: 'Rice',
    quantity: 2,
    unit: 'kg',
    customUnit: undefined,
    categoryId: firstCategory!.id,
    notes: undefined,
  });
  const seeded = await readLocalData();
  const item = seeded.items.find((row) => row.id === itemId)!;
  await createPurchaseIntent(HOUSEHOLD, USER, {
    listId,
    item,
    values: {
      outcome: 'purchased',
      quantity: 2,
      unitPrice: 500,
      totalPrice: 1000,
      storeName: undefined,
      notes: undefined,
    },
  });
  // A second, still-pending row keeps the list estimate meaningful.
  await addListItem(HOUSEHOLD, listId, USER, {
    productId,
    productNameSnapshot: 'Rice',
    quantity: 3,
    unit: 'kg',
    customUnit: undefined,
    categoryId: firstCategory!.id,
    notes: undefined,
  });
  return { listId, productId };
}

describe('updateProduct', () => {
  beforeEach(() => {
    mockStore.clear();
  });

  it('saves every editable field and keeps purchases and lists attached', async () => {
    const { listId, productId } = await seedProductWithHistory();
    const before = await readLocalData();
    const original = before.products.find((row) => row.id === productId)!;
    expect(original.purchaseCount).toBe(1);

    await updateProduct(HOUSEHOLD, USER, productId, {
      name: 'Egyptian rice',
      nameEn: 'Egyptian rice',
      nameAr: 'رز مصري',
      categoryId: secondCategory!.id,
      defaultUnit: 'pack',
      customUnit: undefined,
      lastKnownPrice: 700,
      isFavorite: true,
      notes: undefined,
    });

    const after = await readLocalData();
    const product = after.products.find((row) => row.id === productId)!;
    expect(product.name).toBe('Egyptian rice');
    expect(product.nameEn).toBe('Egyptian rice');
    expect(product.nameAr).toBe('رز مصري');
    expect(product.normalizedNames).toEqual(
      expect.arrayContaining(['egyptian rice', 'رز مصري']),
    );
    expect(product.categoryId).toBe(secondCategory!.id);
    expect(product.defaultUnit).toBe('pack');
    expect(product.customUnit).toBeUndefined();
    expect(product.lastKnownPriceMinor).toBe(700);
    expect(product.isFavorite).toBe(true);
    // History counters and provenance survive the edit.
    expect(product.purchaseCount).toBe(original.purchaseCount);
    expect(product.lastPurchasedAt).toBe(original.lastPurchasedAt);
    expect(product.createdAt).toBe(original.createdAt);
    expect(product.createdBy).toBe(original.createdBy);

    // The rename follows the product into its purchases and list rows.
    expect(after.purchases).toHaveLength(1);
    expect(after.purchases[0]?.productId).toBe(productId);
    expect(after.purchases[0]?.productNameSnapshot).toBe('Egyptian rice');
    expect(after.purchases[0]?.categoryId).toBe(secondCategory!.id);
    expect(after.purchases[0]?.totalPriceMinor).toBe(1000);
    for (const item of after.items.filter((row) => row.productId === productId)) {
      expect(item.productNameSnapshot).toBe('Egyptian rice');
      expect(item.categoryId).toBe(secondCategory!.id);
    }

    // The pending estimate uses the new price: 3 x 700.
    const list = after.shoppingLists.find((row) => row.id === listId)!;
    expect(list.estimatedTotalMinor).toBe(2100);
    expect(list.actualTotalMinor).toBe(1000);
  });

  it('persists manual synonyms on create and lets edits replace or clear them', async () => {
    const { productId } = await createProduct(HOUSEHOLD, USER, {
      name: 'Protein Powder',
      categoryId: firstCategory!.id,
      defaultUnit: 'pack',
      customUnit: undefined,
      synonyms: ['بروتين', 'بروتين بودر'],
    });

    const created = (await readLocalData()).products.find((row) => row.id === productId)!;
    expect(created.synonyms).toEqual(['بروتين', 'بروتين بودر']);

    const baseEdit = {
      name: 'Protein Powder',
      nameEn: undefined,
      nameAr: undefined,
      categoryId: firstCategory!.id,
      defaultUnit: 'pack' as const,
      customUnit: undefined,
      lastKnownPrice: undefined,
      isFavorite: false,
      notes: undefined,
    };
    await updateProduct(HOUSEHOLD, USER, productId, {
      ...baseEdit,
      synonyms: ['بروتين'],
    });
    expect(
      (await readLocalData()).products.find((row) => row.id === productId)?.synonyms,
    ).toEqual(['بروتين']);

    await updateProduct(HOUSEHOLD, USER, productId, { ...baseEdit, synonyms: [] });
    expect(
      (await readLocalData()).products.find((row) => row.id === productId)?.synonyms,
    ).toBeUndefined();
  });

  it('refuses to save a synonym that already belongs to another product', async () => {
    await createProduct(HOUSEHOLD, USER, {
      name: 'Supplement Mix',
      categoryId: firstCategory!.id,
      defaultUnit: 'pack',
      customUnit: undefined,
      synonyms: ['بروتين خاص'],
    });
    const second = await createProduct(HOUSEHOLD, USER, {
      name: 'Cereal Bar',
      categoryId: firstCategory!.id,
      defaultUnit: 'piece',
      customUnit: undefined,
    });

    await expect(
      updateProduct(HOUSEHOLD, USER, second.productId, {
        name: 'Cereal Bar',
        nameEn: undefined,
        nameAr: undefined,
        synonyms: ['بروتين خاص'],
        categoryId: firstCategory!.id,
        defaultUnit: 'piece',
        customUnit: undefined,
        lastKnownPrice: undefined,
        isFavorite: false,
        notes: undefined,
      }),
    ).rejects.toThrow(/already exists/);
    expect(
      (await readLocalData()).products.find((row) => row.id === second.productId)?.synonyms,
    ).toBeUndefined();
  });

  it('clears the price back to what the newest purchase cost', async () => {
    const { productId } = await seedProductWithHistory();

    await updateProduct(HOUSEHOLD, USER, productId, {
      name: 'Rice',
      nameEn: undefined,
      nameAr: undefined,
      categoryId: firstCategory!.id,
      defaultUnit: 'kg',
      customUnit: undefined,
      lastKnownPrice: undefined,
      isFavorite: false,
      notes: undefined,
    });

    const after = await readLocalData();
    expect(after.products.find((row) => row.id === productId)?.lastKnownPriceMinor).toBe(500);
  });

  it('refuses a name another product already uses and leaves the record alone', async () => {
    const { productId } = await seedProductWithHistory();
    await createProduct(HOUSEHOLD, USER, {
      name: 'Sugar',
      categoryId: firstCategory!.id,
      defaultUnit: 'kg',
      customUnit: undefined,
    });

    await expect(
      updateProduct(HOUSEHOLD, USER, productId, {
        name: 'sugar',
        nameEn: undefined,
        nameAr: undefined,
        categoryId: firstCategory!.id,
        defaultUnit: 'kg',
        customUnit: undefined,
        lastKnownPrice: undefined,
        isFavorite: false,
      notes: undefined,
      }),
    ).rejects.toThrow(/already exists/i);

    const after = await readLocalData();
    expect(after.products.find((row) => row.id === productId)?.name).toBe('Rice');
  });

  it('rejects a product that no longer exists', async () => {
    await seedProductWithHistory();
    await expect(
      updateProduct(HOUSEHOLD, USER, 'missing-product', {
        name: 'Ghost',
        nameEn: undefined,
        nameAr: undefined,
        categoryId: firstCategory!.id,
        defaultUnit: 'kg',
        customUnit: undefined,
        lastKnownPrice: undefined,
        isFavorite: false,
      notes: undefined,
      }),
    ).rejects.toThrow();
  });
});
