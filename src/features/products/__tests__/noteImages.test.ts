/**
 * Pictures attached to a product's note: the row is stored with the product, so
 * it survives a restart, and it is removed with the note or with the product.
 */
import { DEFAULT_CATEGORIES } from '@/constants/categories';
import { resetSqlite } from '@/test-utils/sqlite';
import { MAX_NOTE_IMAGES } from '@/utils/noteImages';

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

/** A fresh process over the same SQLite file: this is what an app restart is. */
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
  return { id, fileName: `${id}.jpg`, width: 800, height: 600, createdAt: 1_800_000_000_000 };
}

describe('product note pictures', () => {
  let app: Modules;

  beforeEach(() => {
    mockStore.clear();
    resetSqlite();
    app = load();
  });

  async function seedProduct() {
    counter += 1;
    const name = `Rice ${counter}`;
    const { productId } = await app.products.createProduct(H, U, {
      name,
      categoryId: category.id,
      defaultUnit: 'kg',
      customUnit: undefined,
    });
    return { productId, name };
  }

  async function storedProduct(productId: string) {
    const data = await app.db.readLocalData();
    return data.products.find((row) => row.id === productId);
  }

  it('keeps a picture on the note across a restart', async () => {
    const { productId } = await seedProduct();
    await app.products.addProductNoteImage(H, U, productId, picture('img-1'));

    const restarted = load();
    const product = (await restarted.db.readLocalData()).products.find((row) => row.id === productId);

    expect(product?.noteImages).toEqual([
      {
        id: 'img-1',
        fileName: 'img-1.jpg',
        width: 800,
        height: 600,
        createdAt: 1_800_000_000_000,
        createdBy: U,
      },
    ]);
  });

  it('refuses a picture once the note is full', async () => {
    const { productId } = await seedProduct();
    for (let index = 0; index < MAX_NOTE_IMAGES; index += 1) {
      await app.products.addProductNoteImage(H, U, productId, picture(`img-${index}`));
    }

    await expect(
      app.products.addProductNoteImage(H, U, productId, picture('img-extra')),
    ).rejects.toThrow(/up to/i);

    expect((await storedProduct(productId))?.noteImages).toHaveLength(MAX_NOTE_IMAGES);
  });

  it('refuses a picture for a product that no longer exists', async () => {
    await expect(
      app.products.addProductNoteImage(H, U, 'missing-product', picture('img-1')),
    ).rejects.toThrow(/no longer exists/i);
  });

  it('removes one picture and hands its file back to the caller', async () => {
    const { productId } = await seedProduct();
    await app.products.addProductNoteImage(H, U, productId, picture('img-1'));
    await app.products.addProductNoteImage(H, U, productId, picture('img-2'));

    const removed = await app.products.removeProductNoteImage(H, productId, 'img-1');

    expect(removed?.fileName).toBe('img-1.jpg');
    expect((await storedProduct(productId))?.noteImages?.map((image) => image.id)).toEqual(['img-2']);
  });

  it('treats a picture that is already gone as nothing to do', async () => {
    const { productId } = await seedProduct();
    await app.products.addProductNoteImage(H, U, productId, picture('img-1'));

    await expect(
      app.products.removeProductNoteImage(H, productId, 'img-missing'),
    ).resolves.toBeNull();
    expect((await storedProduct(productId))?.noteImages).toHaveLength(1);
  });

  it('keeps the pictures when only the note text changes', async () => {
    const { productId, name } = await seedProduct();
    await app.products.addProductNoteImage(H, U, productId, picture('img-1'));

    await app.products.updateProduct(H, U, productId, {
      name,
      nameEn: undefined,
      nameAr: undefined,
      categoryId: category.id,
      defaultUnit: 'kg',
      customUnit: undefined,
      lastKnownPrice: undefined,
      isFavorite: false,
      notes: 'Cheapest at the corner shop',
    });

    const product = await storedProduct(productId);
    expect(product?.notes).toBe('Cheapest at the corner shop');
    expect(product?.noteImages?.map((image) => image.id)).toEqual(['img-1']);
  });

  it('deletes the pictures with the product and reports their files', async () => {
    const { productId } = await seedProduct();
    await app.products.addProductNoteImage(H, U, productId, picture('img-1'));
    await app.products.addProductNoteImage(H, U, productId, picture('img-2'));

    const result = await app.products.deleteProduct(H, U, productId);

    expect(result.removedNoteImages.map((image) => image.fileName)).toEqual([
      'img-1.jpg',
      'img-2.jpg',
    ]);
    expect(await storedProduct(productId)).toBeUndefined();
  });

  it('refuses to delete a product with history and keeps its pictures', async () => {
    const { productId, name } = await seedProduct();
    await app.products.addProductNoteImage(H, U, productId, picture('img-1'));

    const listId = await app.lists.createShoppingList(H, U, {
      name: `List ${counter}`,
      description: undefined,
      shoppingDate: undefined,
      status: 'active',
    });
    const itemId = await app.lists.addListItem(H, listId, U, {
      productId,
      productNameSnapshot: name,
      quantity: 1,
      unit: 'kg',
      customUnit: undefined,
      categoryId: category.id,
      notes: undefined,
    });
    const seeded = await app.db.readLocalData();
    const item = seeded.items.find((row) => row.id === itemId)!;
    await app.purchases.createPurchaseIntent(H, U, {
      listId,
      item,
      values: {
        outcome: 'purchased',
        quantity: 1,
        unitPrice: 500,
        totalPrice: 500,
        storeName: undefined,
        notes: undefined,
      },
    });

    await expect(app.products.deleteProduct(H, U, productId)).rejects.toThrow(/archive/i);
    expect((await storedProduct(productId))?.noteImages).toHaveLength(1);
  });
});
