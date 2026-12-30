/**
 * Pictures on a list item's note: stored with the item (so they survive a
 * restart), removed with the item, and gone with the list.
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
};

function load(): Modules {
  jest.resetModules();
  /* eslint-disable @typescript-eslint/no-require-imports */
  const modules: Modules = {
    db: require('@/services/local/db') as Modules['db'],
    products: require('@/features/products/repository') as Modules['products'],
    lists: require('@/features/shopping-lists/repository') as Modules['lists'],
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

describe('list item note pictures', () => {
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
      quantity: 1,
      unit: 'kg',
      customUnit: undefined,
      categoryId: category.id,
      notes: 'The big bag',
    });
    return { listId, itemId, productId };
  }

  async function storedItem(itemId: string) {
    const data = await app.db.readLocalData();
    return data.items.find((row) => row.id === itemId);
  }

  it('keeps a picture on the item note across a restart', async () => {
    const { listId, itemId } = await seedItem();
    await app.lists.addItemNoteImage(H, listId, itemId, U, picture('item-img-1'));

    const restarted = load();
    const item = (await restarted.db.readLocalData()).items.find((row) => row.id === itemId);

    expect(item?.noteImages).toEqual([
      {
        id: 'item-img-1',
        fileName: 'item-img-1.jpg',
        width: 800,
        height: 600,
        createdAt: 1_800_000_000_000,
        createdBy: U,
      },
    ]);
    // The item's own note text is untouched.
    expect(item?.notes).toBe('The big bag');
  });

  it('never puts a list picture on the catalogue product', async () => {
    const { listId, itemId, productId } = await seedItem();
    await app.lists.addItemNoteImage(H, listId, itemId, U, picture('item-img-1'));

    const data = await app.db.readLocalData();
    // The catalogue product keeps its own single picture and never the item's.
    expect(data.products.find((row) => row.id === productId)?.imageFileName).toBeUndefined();
  });

  it('refuses a picture once the note is full', async () => {
    const { listId, itemId } = await seedItem();
    for (let index = 0; index < MAX_NOTE_IMAGES; index += 1) {
      await app.lists.addItemNoteImage(H, listId, itemId, U, picture(`img-${index}`));
    }
    await expect(
      app.lists.addItemNoteImage(H, listId, itemId, U, picture('img-extra')),
    ).rejects.toThrow(/up to/i);
    expect((await storedItem(itemId))?.noteImages).toHaveLength(MAX_NOTE_IMAGES);
  });

  it('removes one picture and hands its file back', async () => {
    const { listId, itemId } = await seedItem();
    await app.lists.addItemNoteImage(H, listId, itemId, U, picture('img-1'));
    await app.lists.addItemNoteImage(H, listId, itemId, U, picture('img-2'));

    const removed = await app.lists.removeItemNoteImage(H, listId, itemId, 'img-1');

    expect(removed?.fileName).toBe('img-1.jpg');
    expect((await storedItem(itemId))?.noteImages?.map((image) => image.id)).toEqual(['img-2']);
  });

  it('takes the pictures with the item when it is removed', async () => {
    const { listId, itemId } = await seedItem();
    await app.lists.addItemNoteImage(H, listId, itemId, U, picture('img-1'));

    await app.lists.deleteListItem(H, listId, itemId, U);

    expect(await storedItem(itemId)).toBeUndefined();
    const data = await app.db.readLocalData();
    // Nothing points at the file any more, so the startup sweep may delete it.
    expect(referencedNoteImageFiles(data).has('img-1.jpg')).toBe(false);
  });

  it('takes the pictures with the whole list', async () => {
    const { listId, itemId } = await seedItem();
    await app.lists.addItemNoteImage(H, listId, itemId, U, picture('img-1'));

    await app.lists.deleteShoppingList(H, listId);

    const data = await app.db.readLocalData();
    expect(data.items.find((row) => row.id === itemId)).toBeUndefined();
    expect(referencedNoteImageFiles(data).has('img-1.jpg')).toBe(false);
  });
});
