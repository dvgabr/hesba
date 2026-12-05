import { seedProductId } from '@/constants/products';
import { addQuickEntries } from '@/features/quick-add/repository';
import { createShoppingList, setListStatus } from '@/features/shopping-lists/repository';
import { readLocalData } from '@/services/local/db';
import { parseQuickAdd } from '@/utils/quickAdd';

const mockStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStore.set(key, value);
    }),
  },
}));

describe('addQuickEntries', () => {
  beforeEach(() => {
    mockStore.clear();
  });

  it('reuses seeded products, creates missing ones and keeps every line pending', async () => {
    const listId = await createShoppingList('local-household', 'local-user', {
      name: 'Quick list',
      description: undefined,
      shoppingDate: undefined,
      status: 'active',
    });
    const parsed = parseQuickAdd(
      [
        '٢ كيلو طماطم ب ٥٠ ج',
        'Tomatoes 1 kg for 20',
        'Tomoto 1 kg for 15',
        'Zebra Beans 2 kg for 40',
        'Milk',
      ].join('\n'),
    );
    expect(parsed.errors).toHaveLength(0);

    const result = await addQuickEntries('local-household', listId, 'local-user', parsed.entries);
    expect(result).toEqual({ added: 5, withPrice: 4, productsCreated: 1 });

    const data = await readLocalData();
    const list = data.shoppingLists.find((entry) => entry.id === listId)!;
    const items = data.items.filter((entry) => entry.listId === listId);

    expect(items).toHaveLength(5);
    // Prices typed in quick add are estimates; no purchase or expense is created.
    expect(list).toMatchObject({
      itemCount: 5,
      purchasedCount: 0,
      actualTotalMinor: 0,
      estimatedTotalMinor: 12_500,
    });
    expect(data.purchases).toHaveLength(0);

    // Arabic, plural English and a one-letter typo all resolve to seeded Tomato.
    const tomatoId = seedProductId('Tomato');
    const arabicTomato = items.find((item) => item.productNameSnapshot === 'طماطم')!;
    const englishTomato = items.find((item) => item.productNameSnapshot === 'Tomatoes')!;
    const typoTomato = items.find((item) => item.productNameSnapshot === 'Tomoto')!;
    expect(arabicTomato.productId).toBe(tomatoId);
    expect(englishTomato.productId).toBe(tomatoId);
    expect(typoTomato.productId).toBe(tomatoId);
    expect(arabicTomato).toMatchObject({
      status: 'pending',
      expectedPriceMinor: 5000,
      quantity: 2,
      unit: 'kg',
      categoryId: 'vegetables',
    });
    expect(arabicTomato.actualPriceMinor).toBeUndefined();
    expect(arabicTomato.purchaseId).toBeUndefined();

    // A product with no match is created once and linked to its item.
    const zebra = data.products.find((product) => product.name === 'Zebra Beans')!;
    expect(zebra.normalizedNames).toContain('zebra beans');
    expect(items.find((item) => item.productNameSnapshot === 'Zebra Beans')?.productId).toBe(zebra.id);

    // A line without a price stays a plan entry with no estimate of its own.
    const milk = items.find((item) => item.productNameSnapshot === 'Milk')!;
    expect(milk).toMatchObject({
      status: 'pending',
      productId: seedProductId('Milk'),
      // The seed catalog recommends liters for milk and the user typed no unit.
      unit: 'L',
    });
    expect(milk.expectedPriceMinor).toBeUndefined();
    expect(milk.actualPriceMinor).toBeUndefined();

    // Catalog price history is only written by real purchases.
    const tomato = data.products.find((product) => product.id === tomatoId)!;
    expect(tomato.purchaseCount).toBe(0);
    expect(tomato.lastKnownPriceMinor).toBeUndefined();

    // Locked lists reject the batch without writing anything.
    await setListStatus('local-household', listId, 'local-user', 'completed');
    await expect(
      addQuickEntries('local-household', listId, 'local-user', parseQuickAdd('Sugar 1 kg 30').entries),
    ).rejects.toBeTruthy();

    const after = await readLocalData();
    expect(after.items.filter((entry) => entry.listId === listId)).toHaveLength(5);
    expect(after.purchases).toHaveLength(0);
  });
});
