import { DEFAULT_CATEGORIES } from '@/constants/categories';
import { resetSqlite } from '@/test-utils/sqlite';
import { referencedNoteImageFiles } from '@/utils/noteImages';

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

type Modules = {
  db: typeof import('@/services/local/db');
  products: typeof import('@/features/products/repository');
  lists: typeof import('@/features/shopping-lists/repository');
  purchases: typeof import('@/features/purchases/repository');
};

function load(): Modules {
  jest.resetModules();
  /* eslint-disable @typescript-eslint/no-require-imports */
  const modules: Modules = {
    db: require('@/services/local/db') as Modules['db'],
    products: require('@/features/products/repository') as Modules['products'],
    lists: require('@/features/shopping-lists/repository') as Modules['lists'],
    purchases: require('@/features/purchases/repository') as Modules['purchases'],
  };
  /* eslint-enable @typescript-eslint/no-require-imports */
  return modules;
}

const H = 'local';
const U = 'local-user';
const [firstCategory, secondCategory] = DEFAULT_CATEGORIES;
let counter = 0;

describe('mergeProducts', () => {
  let app: Modules;

  beforeEach(() => {
    mockStore.clear();
    resetSqlite();
    app = load();
  });

  async function seedList() {
    counter += 1;
    return app.lists.createShoppingList(H, U, {
      name: `Weekly ${counter}`,
      description: undefined,
      shoppingDate: undefined,
      status: 'active',
    });
  }

  async function seedProducts() {
    counter += 1;
    const suffix = String(counter);
    const targetName = `Sugar ${suffix}`;
    const sourceName = `Sukkar ${suffix}`;
    const target = await app.products.createProduct(H, U, {
      name: targetName,
      nameEn: targetName,
      nameAr: undefined,
      categoryId: firstCategory!.id,
      defaultUnit: 'kg',
      customUnit: undefined,
    });
    const source = await app.products.createProduct(H, U, {
      name: sourceName,
      nameEn: undefined,
      nameAr: 'سكر',
      categoryId: secondCategory!.id,
      defaultUnit: 'bag',
      customUnit: undefined,
    });
    return {
      targetId: target.productId,
      sourceId: source.productId,
      targetName,
      sourceName,
    };
  }

  async function buy(
    listId: string,
    productId: string,
    name: string,
    quantity: number,
    unitPrice: number,
  ) {
    const itemId = await app.lists.addListItem(H, listId, U, {
      productId,
      productNameSnapshot: name,
      quantity,
      unit: 'kg',
      customUnit: undefined,
      categoryId: firstCategory!.id,
      notes: undefined,
    });
    const item = (await app.db.readLocalData()).items.find((row) => row.id === itemId)!;
    await app.purchases.createPurchaseIntent(H, U, {
      listId,
      item,
      values: {
        outcome: 'purchased',
        quantity,
        unitPrice,
        totalPrice: unitPrice * quantity,
        storeName: 'Market',
        notes: undefined,
      },
    });
    await new Promise((resolve) => setTimeout(resolve, 5));
    return itemId;
  }

  it('moves history, list rows and aliases into the target product', async () => {
    const { targetId, sourceId, targetName, sourceName } = await seedProducts();
    const listId = await seedList();

    // Target keeps its own picture; the source picture becomes unused.
    await app.products.setProductImage(H, U, targetId, 'target.jpg');
    await app.products.setProductImage(H, U, sourceId, 'source.jpg');
    await app.products.updateProduct(H, U, sourceId, {
      name: sourceName,
      nameEn: undefined,
      nameAr: 'سكر',
      synonyms: ['سكر ناعم', 'sugar cubes'],
      categoryId: secondCategory!.id,
      defaultUnit: 'bag',
      customUnit: undefined,
      lastKnownPrice: undefined,
      isFavorite: false,
      notes: 'The good brand',
    });

    await buy(listId, targetId, targetName, 1, 400);
    // Source purchase is newer and more expensive; it becomes the latest price.
    await buy(listId, sourceId, sourceName, 2, 650);

    const pendingSource = await app.lists.addListItem(H, listId, U, {
      productId: sourceId,
      productNameSnapshot: sourceName,
      quantity: 3,
      unit: 'kg',
      customUnit: undefined,
      categoryId: secondCategory!.id,
      notes: undefined,
    });

    const before = await app.db.readLocalData();
    expect(before.products.find((row) => row.id === sourceId)?.purchaseCount).toBe(1);

    const result = await app.products.mergeProducts(H, U, sourceId, targetId);

    expect(result).toMatchObject({
      productId: targetId,
      movedRows: 2,
      movedPurchases: 1,
      removedProductImage: 'source.jpg',
    });

    const data = await app.db.readLocalData();
    const target = data.products.find((row) => row.id === targetId)!;
    const source = data.products.find((row) => row.id === sourceId);
    expect(source).toBeUndefined();
    expect(target).toMatchObject({
      name: targetName,
      nameAr: 'سكر',
      notes: 'The good brand',
      categoryId: firstCategory!.id,
      imageFileName: 'target.jpg',
      purchaseCount: 2,
      lastKnownPriceMinor: 650,
    });
    expect(target.normalizedNames).toEqual(
      expect.arrayContaining([
        targetName.toLowerCase(),
        'سكر',
      ]),
    );
    expect(target.synonyms).toEqual(expect.arrayContaining(['سكر ناعم', 'sugar cubes']));

    expect(data.purchases).toHaveLength(2);
    for (const purchase of data.purchases) {
      expect(purchase.productId).toBe(targetId);
      expect(purchase.productNameSnapshot).toBe(targetName);
      expect(purchase.categoryId).toBe(firstCategory!.id);
    }

    for (const item of data.items) {
      expect(item.productId).toBe(targetId);
      expect(item.productNameSnapshot).toBe(targetName);
      expect(item.categoryId).toBe(firstCategory!.id);
    }
    expect(data.purchaseIntents.every((intent) => intent.productId === targetId)).toBe(true);

    // Purchases 400 + 1300, and 3 pending kg at the latest price (3 * 650).
    const list = data.shoppingLists.find((row) => row.id === listId)!;
    expect(list.actualTotalMinor).toBe(1700);
    expect(list.estimatedTotalMinor).toBe(1950);
    const pendingRow = data.items.find((row) => row.id === pendingSource)!;
    expect(pendingRow.status).toBe('pending');

    expect(data.activityLogs[0]).toMatchObject({
      action: 'product_merged',
      entityId: targetId,
      metadata: expect.objectContaining({
        name: targetName,
        movedRows: 2,
        movedPurchases: 1,
      }),
    });

    // The old picture is no longer referenced anywhere.
    expect(referencedNoteImageFiles(data).has('source.jpg')).toBe(false);
  });

  it('adopts the source picture and starting price when the target lacks them', async () => {
    const { targetId, sourceId, sourceName } = await seedProducts();
    const listId = await seedList();
    await app.products.setProductImage(H, U, sourceId, 'source-only.jpg');
    await app.products.updateProduct(H, U, sourceId, {
      name: sourceName,
      nameEn: undefined,
      nameAr: 'سكر',
      categoryId: secondCategory!.id,
      defaultUnit: 'bag',
      customUnit: undefined,
      lastKnownPrice: 1200,
      isFavorite: true,
      notes: undefined,
    });
    await app.lists.addListItem(H, listId, U, {
      productId: sourceId,
      productNameSnapshot: sourceName,
      quantity: 2,
      unit: 'bag',
      customUnit: undefined,
      categoryId: secondCategory!.id,
      notes: undefined,
    });

    const result = await app.products.mergeProducts(H, U, sourceId, targetId);
    expect(result.removedProductImage).toBeNull();

    const data = await app.db.readLocalData();
    const target = data.products.find((row) => row.id === targetId)!;
    expect(target.imageFileName).toBe('source-only.jpg');
    expect(target.lastKnownPriceMinor).toBe(1200);
    expect(target.isFavorite).toBe(true);
    expect(target.purchaseCount).toBe(0);
    expect(referencedNoteImageFiles(data).has('source-only.jpg')).toBe(true);
    const list = data.shoppingLists.find((row) => row.id === listId)!;
    expect(list.estimatedTotalMinor).toBe(2400);
  });

  it('revives an archived target when an active product is merged into it', async () => {
    const { targetId, sourceId } = await seedProducts();
    await app.products.archiveProduct(H, targetId);

    await app.products.mergeProducts(H, U, sourceId, targetId);

    const data = await app.db.readLocalData();
    expect(data.products.find((row) => row.id === targetId)?.isActive).toBe(true);
  });

  it('refuses a missing product or a merge into itself without changing anything', async () => {
    const { targetId, sourceId } = await seedProducts();

    await expect(app.products.mergeProducts(H, U, sourceId, sourceId)).rejects.toThrow(
      /itself/i,
    );
    await expect(app.products.mergeProducts(H, U, sourceId, 'missing')).rejects.toThrow(
      /no longer exists/i,
    );
    await expect(app.products.mergeProducts(H, U, 'missing', targetId)).rejects.toThrow(
      /no longer exists/i,
    );

    const data = await app.db.readLocalData();
    expect(data.products.map((row) => row.id)).toEqual(
      expect.arrayContaining([targetId, sourceId]),
    );
  });
});
