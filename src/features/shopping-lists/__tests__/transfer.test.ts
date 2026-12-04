import type { Category, ShoppingList, ShoppingListItem } from '@/types';
import {
  LIST_TRANSFER_FORMAT,
  LIST_TRANSFER_VERSION,
  buildListTransfer,
  parseListTransfer,
  resolveImportedList,
} from '../transfer';

function category(overrides: Partial<Category> = {}): Category {
  return {
    id: 'dairy',
    householdId: 'local-household',
    name: 'Dairy & Eggs',
    nameAr: 'ألبان وبيض',
    icon: 'milk',
    color: '#F9A825',
    isActive: true,
    isDefault: true,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

function list(overrides: Partial<ShoppingList> = {}): ShoppingList {
  return {
    id: 'list-1',
    householdId: 'local-household',
    name: 'Weekly groceries',
    description: 'Friday run',
    shoppingDate: '2026-12-05',
    status: 'active',
    createdBy: 'local-user',
    createdAt: 1,
    updatedAt: 1,
    updatedBy: 'local-user',
    itemCount: 1,
    purchasedCount: 0,
    estimatedTotalMinor: 0,
    actualTotalMinor: 0,
    ...overrides,
  };
}

function item(overrides: Partial<ShoppingListItem> = {}): ShoppingListItem {
  return {
    id: 'item-1',
    householdId: 'local-household',
    listId: 'list-1',
    productNameSnapshot: 'Milk',
    quantity: 2,
    unit: 'L',
    categoryId: 'dairy',
    notes: 'Full fat',
    status: 'pending',
    addedBy: 'local-user',
    addedAt: 1,
    updatedAt: 1,
    updatedBy: 'local-user',
    ...overrides,
  };
}

describe('list transfer format', () => {
  it('round-trips a list and keeps only planning fields', () => {
    const payload = buildListTransfer(list(), [item()], [category()]);
    const parsed = parseListTransfer(JSON.stringify(payload));

    expect(parsed.format).toBe(LIST_TRANSFER_FORMAT);
    expect(parsed.version).toBe(LIST_TRANSFER_VERSION);
    expect(parsed.list).toMatchObject({ name: 'Weekly groceries', status: 'active' });
    expect(parsed.items[0]).toMatchObject({
      productName: 'Milk',
      quantity: 2,
      unit: 'L',
      categoryId: 'dairy',
      categoryName: 'Dairy & Eggs',
    });
    // Purchase data is deliberately not part of the portable payload.
    expect(parsed.items[0]).not.toHaveProperty('actualPriceMinor');
    expect(parsed.items[0]).not.toHaveProperty('purchaseId');
  });

  it('rejects unrelated JSON with a user-facing error', () => {
    expect(() => parseListTransfer('not json')).toThrow('not a shopping list export');
    expect(() => parseListTransfer('{"format":"other"}')).toThrow('not a shopping list export');
  });

  it('matches categories by English or Arabic name and falls back to Other', () => {
    const categories = [category(), category({ id: 'other', name: 'Other', nameAr: 'أخرى' })];
    const payload = parseListTransfer(
      JSON.stringify({
        format: LIST_TRANSFER_FORMAT,
        version: LIST_TRANSFER_VERSION,
        exportedAt: 1,
        list: { name: 'Weekly groceries', status: 'active' },
        items: [
          {
            productName: 'Milk',
            quantity: 1,
            unit: 'L',
            categoryId: 'stale-id',
            categoryName: 'Dairy & Eggs',
          },
          {
            productName: 'Eggs',
            quantity: 1,
            unit: 'piece',
            categoryId: 'stale-id',
            categoryNameAr: 'ألبان وبيض',
          },
          {
            productName: 'Soap',
            quantity: 1,
            unit: 'piece',
            categoryId: 'stale-id',
            categoryName: 'Missing',
          },
        ],
      }),
    );

    const resolved = resolveImportedList(payload, categories);

    expect(resolved.items.map((entry) => entry.categoryId)).toEqual(['dairy', 'dairy', 'other']);
  });

  it('keeps imported lists editable', () => {
    const completed = buildListTransfer(list({ status: 'completed' }), [], [category()]);
    expect(resolveImportedList(completed, [category()]).status).toBe('draft');

    const active = buildListTransfer(list({ status: 'active' }), [], [category()]);
    expect(resolveImportedList(active, [category()]).status).toBe('active');
  });
});
