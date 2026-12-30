import { DEFAULT_CATEGORIES } from '@/constants/categories';
import {
  archiveProduct,
  createProduct,
  deleteProduct,
  selectProductDependents,
} from '@/features/products/repository';
import { filterProducts } from '@/features/products/productMatching';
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

const H = 'local';
const U = 'local-user';
const category = DEFAULT_CATEGORIES[0]!;
let counter = 0;

async function seed() {
  counter += 1;
  const name = `Mistake ${counter}`;
  const listId = await createShoppingList(H, U, {
    name: `List ${counter}`, description: undefined, shoppingDate: undefined, status: 'active',
  });
  const { productId } = await createProduct(H, U, {
    name, categoryId: category.id, defaultUnit: 'kg', customUnit: undefined,
  });
  const addRow = () =>
    addListItem(H, listId, U, {
      productId, productNameSnapshot: name, quantity: 1, unit: 'kg', customUnit: undefined,
      categoryId: category.id, notes: undefined,
    });
  return { listId, productId, name, addRow };
}

describe('deleteProduct', () => {
  it('deletes an unused product', async () => {
    const { productId } = await seed();
    // No picture on this product, so nothing extra comes back with the delete.
    await expect(deleteProduct(H, U, productId)).resolves.toEqual({
      removedRows: 0,
      removedProductImage: null,
    });
    const data = await readLocalData();
    expect(data.products.find((p) => p.id === productId)).toBeUndefined();
    expect(data.activityLogs[0]).toMatchObject({ action: 'product_deleted', entityId: productId });
  });

  it('removes open list rows with it and re-totals the list', async () => {
    const { listId, productId, addRow } = await seed();
    await addRow();
    await addRow();
    expect(selectProductDependents(await readLocalData(), productId).pendingRows).toBe(2);
    await expect(deleteProduct(H, U, productId)).resolves.toEqual({
      removedRows: 2,
      removedProductImage: null,
    });
    const data = await readLocalData();
    expect(data.items.filter((row) => row.listId === listId)).toHaveLength(0);
    const list = data.shoppingLists.find((l) => l.id === listId)!;
    expect(list.itemCount).toBe(0);
    expect(list.estimatedTotalMinor).toBe(0);
  });

  it('refuses a product with purchases and changes nothing', async () => {
    const { listId, productId, addRow } = await seed();
    const itemId = await addRow();
    const openRow = await addRow();
    const item = (await readLocalData()).items.find((row) => row.id === itemId)!;
    await createPurchaseIntent(H, U, {
      listId, item,
      values: { outcome: 'purchased', quantity: 1, unitPrice: 500, totalPrice: 500, storeName: undefined, notes: undefined },
    });
    await expect(deleteProduct(H, U, productId)).rejects.toMatchObject({ code: 'product/has-history' });
    const data = await readLocalData();
    expect(data.products.find((p) => p.id === productId)).toBeDefined();
    expect(data.purchases.filter((p) => p.productId === productId)).toHaveLength(1);
    expect(data.items.find((row) => row.id === openRow)).toBeDefined();
  });

  it('archives instead: hidden from search, history kept, restored by re-adding the name', async () => {
    const { productId, name } = await seed();
    await archiveProduct(H, productId);
    let data = await readLocalData();
    const archived = data.products.find((p) => p.id === productId)!;
    expect(archived.isActive).toBe(false);
    expect(filterProducts(data.products, name, null, 'name').map((p) => p.id)).not.toContain(productId);

    const again = await createProduct(H, U, {
      name, categoryId: category.id, defaultUnit: 'kg', customUnit: undefined,
    });
    expect(again).toEqual({ productId, created: false });
    data = await readLocalData();
    expect(data.products.find((p) => p.id === productId)!.isActive).toBe(true);
  });

  it('reports a missing product', async () => {
    await expect(deleteProduct(H, U, 'nope')).rejects.toMatchObject({ code: 'product/missing' });
  });
});
