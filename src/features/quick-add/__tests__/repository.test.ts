import { seedProductId } from '@/constants/products';
import { addQuickEntries, undoQuickEntries } from '@/features/quick-add/repository';
import { createShoppingList, setListStatus } from '@/features/shopping-lists/repository';
import { readLocalData } from '@/services/local/db';
import { parseQuickAdd } from '@/utils/quickAdd';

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
    expect(result).toMatchObject({
      added: 5,
      withPrice: 4,
      productsCreated: 1,
      categoriesCreated: 0,
    });
    // The batch reports what it wrote so the screen can take it back.
    expect(result.itemIds).toHaveLength(5);
    expect(result.createdProductIds).toHaveLength(1);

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

  it('reuses existing categories, creates a new one once and persists notes', async () => {
    const listId = await createShoppingList('local-household', 'local-user', {
      name: 'Category list',
      description: undefined,
      shoppingDate: undefined,
      status: 'active',
    });
    const parsed = parseQuickAdd(
      [
        'جركن معطر ملابس (بريحة النفاذة) ب ١٠٠ جنيه من المنظفات',
        'معطر ملابس (لافندر) ب ٩٠ من المنظفات',
        '٢ كيلو مانجو من الفواكه',
        '٣ كيلو موز من قسم البحر',
        '٤ كيلو تفاح من قسم البحر',
      ].join('\n'),
    );
    expect(parsed.errors).toHaveLength(0);

    const result = await addQuickEntries('local-household', listId, 'local-user', parsed.entries);
    expect(result).toMatchObject({
      added: 5,
      withPrice: 2,
      productsCreated: 1,
      categoriesCreated: 1,
    });

    const data = await readLocalData();
    const items = data.items.filter((entry) => entry.listId === listId);

    // "المنظفات" is an alias for the built-in Household Supplies category.
    const perfumes = items.filter((item) => item.productNameSnapshot === 'معطر ملابس');
    expect(perfumes).toHaveLength(2);
    expect(perfumes[0]).toMatchObject({
      categoryId: 'household',
      notes: 'بريحة النفاذة',
      expectedPriceMinor: 10_000,
    });
    expect(perfumes[1]).toMatchObject({ categoryId: 'household', notes: 'لافندر' });
    // Different variants share one catalog product.
    expect(perfumes[0]?.productId).toBe(perfumes[1]?.productId);
    expect(data.products.filter((product) => product.name === 'معطر ملابس')).toHaveLength(1);

    // "الفواكه" resolves to the seeded Fruits category.
    expect(items.find((item) => item.productNameSnapshot === 'مانجو')).toMatchObject({
      categoryId: 'fruits',
    });

    // The unknown category is created once and shared by both items.
    const created = data.categories.filter((category) => category.name === 'البحر');
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({ isDefault: false, isActive: true });
    for (const name of ['موز', 'تفاح']) {
      expect(items.find((item) => item.productNameSnapshot === name)?.categoryId).toBe(
        created[0]!.id,
      );
    }

    // Contacts: one item, one category, no purchase or expense side effects.
    expect(data.purchases).toHaveLength(0);
    expect(data.activityLogs.filter((log) => log.action === 'category_created' && log.entityId === created[0]!.id)).toHaveLength(1);
  });

  it('does not duplicate the batch when the same operation is retried', async () => {
    const listId = await createShoppingList('local-household', 'local-user', {
      name: 'Retry list',
      description: undefined,
      shoppingDate: undefined,
      status: 'active',
    });
    const entries = parseQuickAdd('٢ كيلو طماطم ب ٥٠\nزيت ١ لتر').entries;

    const first = await addQuickEntries('local-household', listId, 'local-user', entries, {
      operationId: 'retry-operation',
    });
    expect(first.added).toBe(2);
    const afterFirst = await readLocalData();
    const productCount = afterFirst.products.length;

    const second = await addQuickEntries('local-household', listId, 'local-user', entries, {
      operationId: 'retry-operation',
    });
    expect(second.added).toBe(0);
    expect(second.withPrice).toBe(0);

    const afterSecond = await readLocalData();
    expect(afterSecond.items.filter((item) => item.listId === listId)).toHaveLength(2);
    expect(afterSecond.products).toHaveLength(productCount);
    expect(afterSecond.purchases).toHaveLength(0);
  });
});

describe('undoQuickEntries', () => {
  beforeEach(() => {
    mockStore.clear();
  });

  it('removes exactly the batch it is given and leaves the rest of the list', async () => {
    const listId = await createShoppingList('local-household', 'local-user', {
      name: 'Trip',
      description: undefined,
      shoppingDate: undefined,
      status: 'active',
    });

    const kept = await addQuickEntries(
      'local-household',
      listId,
      'local-user',
      parseQuickAdd('لبن ٢ لتر ب ٤٠').entries,
      { operationId: 'first-trip' },
    );
    const batch = await addQuickEntries(
      'local-household',
      listId,
      'local-user',
      parseQuickAdd('زعفران هندي ١ كيس ب ٣٠٠\n٢ كيلو طماطم ب ٥٠').entries,
      { operationId: 'second-trip' },
    );
    expect(batch.added).toBe(2);

    // Snapshot the counts: readLocalData hands back the live store object.
    const before = await readLocalData();
    const productCountBefore = before.products.length;
    const createdProductIds = batch.createdProductIds;
    expect(createdProductIds.length).toBeGreaterThan(0);

    const undo = await undoQuickEntries('local-user', {
      listId,
      itemIds: batch.itemIds,
      productIds: batch.createdProductIds,
      categoryIds: batch.createdCategoryIds,
    });

    expect(undo.removed).toBe(2);
    const after = await readLocalData();
    const remaining = after.items.filter((item) => item.listId === listId);
    expect(remaining.map((item) => item.id)).toEqual(kept.itemIds);
    // A product this batch created goes with it; a reused one stays.
    expect(after.products.some((product) => product.id === createdProductIds[0])).toBe(false);
    expect(after.products.length).toBe(productCountBefore - createdProductIds.length);
    const list = after.shoppingLists.find((entry) => entry.id === listId)!;
    expect(list.itemCount).toBe(1);
    expect(list.estimatedTotalMinor).toBe(4000);
    expect(after.purchases).toHaveLength(0);
  });

  it('is a no-op when the batch was already taken back', async () => {
    const listId = await createShoppingList('local-household', 'local-user', {
      name: 'Twice',
      description: undefined,
      shoppingDate: undefined,
      status: 'active',
    });
    const batch = await addQuickEntries(
      'local-household',
      listId,
      'local-user',
      parseQuickAdd('٢ كيلو طماطم ب ٥٠').entries,
      { operationId: 'once' },
    );

    await undoQuickEntries('local-user', { listId, itemIds: batch.itemIds });
    const second = await undoQuickEntries('local-user', { listId, itemIds: batch.itemIds });

    expect(second.removed).toBe(0);
    const after = await readLocalData();
    expect(after.items.filter((item) => item.listId === listId)).toHaveLength(0);
  });
});
