import { DEFAULT_CATEGORIES } from '@/constants/categories';
import { createProduct, updateProduct } from '@/features/products/repository';
import { canUndoPurchase } from '@/features/purchases/purchasePolicy';
import { createPurchaseIntent, undoPurchase } from '@/features/purchases/repository';
import { addListItem, createShoppingList, setListStatus } from '@/features/shopping-lists/repository';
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
const mine = <T extends { shoppingListId?: string }>(rows: T[], listId: string): T[] =>
  rows.filter((row) => row.shoppingListId === listId);

async function setup() {
  counter += 1;
  const productName = `Rice ${counter}`;
  const listId = await createShoppingList(H, U, {
    name: 'Weekly', description: undefined, shoppingDate: undefined, status: 'active',
  });
  const { productId } = await createProduct(H, U, {
    name: productName, categoryId: category.id, defaultUnit: 'kg', customUnit: undefined,
  });
  const add = (quantity: number) =>
    addListItem(H, listId, U, {
      productId, productNameSnapshot: productName, quantity, unit: 'kg', customUnit: undefined,
      categoryId: category.id, notes: 'brand X',
    });
  const buy = async (itemId: string, unitPrice: number, quantity: number, notes?: string) => {
    const item = (await readLocalData()).items.find((row) => row.id === itemId)!;
    await createPurchaseIntent(H, U, {
      listId, item,
      values: {
        outcome: 'purchased', quantity, unitPrice, totalPrice: unitPrice * quantity,
        storeName: 'Metro', notes,
      },
    });
    // purchasedAt is Date.now(): keep the two purchases distinguishable.
    await new Promise((resolve) => setTimeout(resolve, 5));
  };
  return { listId, productId, add, buy };
}

describe('undoPurchase', () => {
  beforeEach(() => mockStore.clear());

  it('reopens the item and removes the purchase, totals and stats with it', async () => {
    const { listId, productId, add, buy } = await setup();
    const first = await add(2);
    const second = await add(1);
    await buy(first, 500, 2, 'on offer');
    await buy(second, 700, 1);

    let data = await readLocalData();
    expect(data.products.find((p) => p.id === productId)).toMatchObject({
      purchaseCount: 2, lastKnownPriceMinor: 700,
    });

    await undoPurchase(H, U, { listId, itemId: second });
    data = await readLocalData();
    const item = data.items.find((row) => row.id === second)!;
    expect(item.status).toBe('pending');
    expect(item.purchaseId).toBeUndefined();
    expect(item.actualPriceMinor).toBeUndefined();
    expect(item.storeName).toBeUndefined();
    expect(item.notes).toBe('brand X');
    expect(mine(data.purchases, listId)).toHaveLength(1);
    expect(mine(data.purchases, listId)[0]!.itemId).toBe(first);
    expect(data.purchaseIntents.filter((i) => i.itemId === second)).toHaveLength(0);
    // The price falls back to the purchase that is still there.
    expect(data.products.find((p) => p.id === productId)).toMatchObject({
      purchaseCount: 1, lastKnownPriceMinor: 500,
    });
    const list = data.shoppingLists.find((l) => l.id === listId)!;
    expect(list.purchasedCount).toBe(1);
    expect(list.actualTotalMinor).toBe(1000);
    expect(data.activityLogs[0]).toMatchObject({
      action: 'purchase_undone', entityId: second,
      metadata: expect.objectContaining({ totalPriceMinor: 700 }),
    });
  });

  it('can be bought again after an undo without a duplicate expense', async () => {
    const { listId, add, buy } = await setup();
    const id = await add(1);
    await buy(id, 900, 1);
    await undoPurchase(H, U, { listId, itemId: id });
    await buy(id, 800, 1);
    const data = await readLocalData();
    expect(mine(data.purchases, listId)).toHaveLength(1);
    expect(mine(data.purchases, listId)[0]!.totalPriceMinor).toBe(800);
    expect(data.shoppingLists.find((l) => l.id === listId)!.actualTotalMinor).toBe(800);
  });

  it('keeps a manually set starting price when the only purchase is undone', async () => {
    const { listId, productId, add, buy } = await setup();
    await updateProduct(H, U, productId, {
      name: 'Rice renamed', nameEn: undefined, nameAr: undefined, categoryId: category.id,
      defaultUnit: 'kg', customUnit: undefined, lastKnownPrice: 450, isFavorite: false,
      notes: 'buy the 5 kg bag',
    });
    const id = await add(1);
    await buy(id, 900, 1);
    await undoPurchase(H, U, { listId, itemId: id });
    const product = (await readLocalData()).products.find((p) => p.id === productId)!;
    // 900 came from the purchase and is dropped; no purchase is left to supply a price.
    expect(product.lastKnownPriceMinor).toBeUndefined();
    expect(product.purchaseCount).toBe(0);
    expect(product.lastPurchasedAt).toBeUndefined();
    expect(product.notes).toBe('buy the 5 kg bag');
  });

  it('refuses a pending item and a locked list, and changes nothing', async () => {
    const { listId, add, buy } = await setup();
    const id = await add(1);
    await expect(undoPurchase(H, U, { listId, itemId: id })).rejects.toThrow(/nothing to undo/);
    await buy(id, 900, 1);
    await setListStatus(H, listId, U, 'completed');
    await expect(undoPurchase(H, U, { listId, itemId: id })).rejects.toThrow(/locked/);
    const data = await readLocalData();
    expect(mine(data.purchases, listId)).toHaveLength(1);
    expect(data.items.find((row) => row.id === id)!.status).toBe('purchased');
  });

  it('policy allows undo only for admins on unlocked lists with a confirmed item', () => {
    expect(canUndoPurchase('admin', 'active', 'purchased')).toBe(true);
    expect(canUndoPurchase('admin', 'draft', 'unavailable')).toBe(true);
    expect(canUndoPurchase('admin', 'active', 'pending')).toBe(false);
    expect(canUndoPurchase('admin', 'completed', 'purchased')).toBe(false);
    expect(canUndoPurchase('member', 'active', 'purchased')).toBe(false);
  });
});
