/**
 * Pictures on a purchase's note: saved with the purchase, kept with an
 * unavailable attempt, replaced on edit without leaving old files behind, and
 * returned for deletion when the purchase is undone.
 */
import { DEFAULT_CATEGORIES } from '@/constants/categories';
import { resetSqlite } from '@/test-utils/sqlite';
import { MAX_NOTE_IMAGES, referencedNoteImageFiles } from '@/utils/noteImages';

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
const category = DEFAULT_CATEGORIES[0]!;
let counter = 0;

function picture(id: string) {
  return {
    id,
    fileName: `${id}.jpg`,
    width: 800,
    height: 600,
    createdAt: 1_800_000_000_000,
    createdBy: U,
  };
}

const purchasedValues = {
  outcome: 'purchased' as const,
  quantity: 2,
  unitPrice: 500,
  totalPrice: 1000,
  storeName: 'Metro',
  notes: undefined,
};

describe('purchase note pictures', () => {
  let app: Modules;

  beforeEach(() => {
    mockStore.clear();
    resetSqlite();
    app = load();
  });

  async function seedItem() {
    counter += 1;
    const listId = await app.lists.createShoppingList(H, U, {
      name: `List ${counter}`,
      description: undefined,
      shoppingDate: undefined,
      status: 'active',
    });
    const { productId } = await app.products.createProduct(H, U, {
      name: `Rice ${counter}`,
      categoryId: category.id,
      defaultUnit: 'kg',
      customUnit: undefined,
    });
    const itemId = await app.lists.addListItem(H, listId, U, {
      productId,
      productNameSnapshot: `Rice ${counter}`,
      quantity: 2,
      unit: 'kg',
      customUnit: undefined,
      categoryId: category.id,
      notes: undefined,
    });
    const data = await app.db.readLocalData();
    return { listId, itemId, productId, item: data.items.find((row) => row.id === itemId)! };
  }

  it('stores pictures on the purchase and keeps them referenced', async () => {
    const { listId, itemId, item } = await seedItem();
    await app.purchases.createPurchaseIntent(H, U, {
      listId,
      item,
      values: purchasedValues,
      noteImages: [picture('purchase-img-1'), picture('purchase-img-2')],
    });

    const data = await app.db.readLocalData();
    const purchase = data.purchases.find((row) => row.itemId === itemId)!;
    expect(purchase.noteImages?.map((image) => image.fileName)).toEqual([
      'purchase-img-1.jpg',
      'purchase-img-2.jpg',
    ]);
    const referenced = referencedNoteImageFiles(data);
    expect(referenced.has('purchase-img-1.jpg')).toBe(true);
    expect(referenced.has('purchase-img-2.jpg')).toBe(true);
  });

  it('keeps pictures with an unavailable attempt and removes them on undo', async () => {
    const { listId, itemId, item } = await seedItem();
    await app.purchases.createPurchaseIntent(H, U, {
      listId,
      item,
      values: {
        outcome: 'unavailable',
        quantity: 0,
        unitPrice: 0,
        totalPrice: 0,
        storeName: undefined,
        notes: undefined,
      },
      noteImages: [picture('unavailable-img')],
    });

    let data = await app.db.readLocalData();
    expect(data.purchases.find((row) => row.itemId === itemId)).toBeUndefined();
    const intent = data.purchaseIntents.find((row) => row.itemId === itemId)!;
    expect(intent.outcome).toBe('unavailable');
    expect(intent.noteImages?.map((image) => image.fileName)).toEqual(['unavailable-img.jpg']);
    expect(referencedNoteImageFiles(data).has('unavailable-img.jpg')).toBe(true);

    const removed = await app.purchases.undoPurchase(H, U, { listId, itemId });
    expect(removed).toEqual(['unavailable-img.jpg']);
    data = await app.db.readLocalData();
    expect(data.purchaseIntents.find((row) => row.itemId === itemId)).toBeUndefined();
    expect(referencedNoteImageFiles(data).has('unavailable-img.jpg')).toBe(false);
  });

  it('replaces pictures on edit and reports the files no longer used', async () => {
    const { listId, itemId, item } = await seedItem();
    await app.purchases.createPurchaseIntent(H, U, {
      listId,
      item,
      values: purchasedValues,
      noteImages: [picture('old-1'), picture('old-2')],
    });

    const replaced = await app.purchases.updatePurchase(H, U, {
      listId,
      item,
      values: { ...purchasedValues, notes: 'receipt photo' },
      noteImages: [picture('old-2'), picture('new-1')],
    });
    expect(replaced.removedNoteImageFiles).toEqual(['old-1.jpg']);

    let data = await app.db.readLocalData();
    let purchase = data.purchases.find((row) => row.itemId === itemId)!;
    expect(purchase.noteImages?.map((image) => image.fileName)).toEqual([
      'old-2.jpg',
      'new-1.jpg',
    ]);
    expect(referencedNoteImageFiles(data).has('old-1.jpg')).toBe(false);

    const cleared = await app.purchases.updatePurchase(H, U, {
      listId,
      item,
      values: { ...purchasedValues, notes: undefined },
      noteImages: [],
    });
    expect([...cleared.removedNoteImageFiles].sort()).toEqual(['new-1.jpg', 'old-2.jpg']);

    data = await app.db.readLocalData();
    purchase = data.purchases.find((row) => row.itemId === itemId)!;
    expect(purchase.noteImages).toBeUndefined();
    const referenced = referencedNoteImageFiles(data);
    expect(referenced.has('old-2.jpg')).toBe(false);
    expect(referenced.has('new-1.jpg')).toBe(false);
  });

  it('undoes a purchase and returns its picture files', async () => {
    const { listId, itemId, item } = await seedItem();
    await app.purchases.createPurchaseIntent(H, U, {
      listId,
      item,
      values: purchasedValues,
      noteImages: [picture('undo-img')],
    });

    const removed = await app.purchases.undoPurchase(H, U, { listId, itemId });
    expect(removed).toEqual(['undo-img.jpg']);

    const data = await app.db.readLocalData();
    expect(data.purchases.find((row) => row.itemId === itemId)).toBeUndefined();
    expect(referencedNoteImageFiles(data).has('undo-img.jpg')).toBe(false);
  });

  it('refuses more pictures than a note holds and stores nothing', async () => {
    const { listId, itemId, item } = await seedItem();
    const tooMany = Array.from({ length: MAX_NOTE_IMAGES + 1 }, (_, index) =>
      picture(`extra-${index}`),
    );

    await expect(
      app.purchases.createPurchaseIntent(H, U, {
        listId,
        item,
        values: purchasedValues,
        noteImages: tooMany,
      }),
    ).rejects.toThrow(/up to/i);

    const data = await app.db.readLocalData();
    expect(data.purchases.find((row) => row.itemId === itemId)).toBeUndefined();
  });

  it('stores pictures passed when a list item is first added', async () => {
    const listId = await app.lists.createShoppingList(H, U, {
      name: 'With note picture',
      description: undefined,
      shoppingDate: undefined,
      status: 'active',
    });
    const itemId = await app.lists.addListItem(
      H,
      listId,
      U,
      {
        productId: undefined,
        productNameSnapshot: 'Bread',
        quantity: 1,
        unit: 'piece',
        customUnit: undefined,
        categoryId: category.id,
        notes: undefined,
      },
      [picture('added-img')],
    );

    const item = (await app.db.readLocalData()).items.find((row) => row.id === itemId)!;
    expect(item.noteImages?.map((image) => image.fileName)).toEqual(['added-img.jpg']);
    expect(item.noteImages?.[0]?.createdBy).toBe(U);
  });
});
