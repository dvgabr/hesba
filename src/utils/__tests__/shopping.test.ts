import type { ShoppingListItem } from '@/types';
import {
  groupItemsByCategory,
  isGroupComplete,
  isPurchased,
  listProgress,
  sortGroupsByProgress,
  sortItemsPurchasedLast,
} from '../shopping';

function item(overrides: Partial<ShoppingListItem>): ShoppingListItem {
  return {
    id: 'item-1',
    householdId: 'household',
    listId: 'list',
    productNameSnapshot: 'Rice',
    quantity: 1,
    unit: 'kg',
    categoryId: 'groceries',
    status: 'pending',
    addedBy: 'uid',
    addedAt: 1,
    updatedAt: 1,
    updatedBy: 'uid',
    ...overrides,
  };
}

describe('shopping list aggregation', () => {
  it('groups items by category and calculates actual subtotals', () => {
    const groups = groupItemsByCategory([
      item({ id: '1', categoryId: 'groceries', actualPriceMinor: 8000, status: 'purchased' }),
      item({ id: '2', categoryId: 'vegetables', actualPriceMinor: 1200, status: 'purchased' }),
      item({ id: '3', categoryId: 'groceries' }),
    ], ['vegetables', 'groceries']);

    expect(groups.map((group) => group.categoryId)).toEqual(['vegetables', 'groceries']);
    expect(groups[0]).toMatchObject({ itemCount: 1, purchasedCount: 1, actualTotalMinor: 1200 });
    expect(groups[1]).toMatchObject({ itemCount: 2, purchasedCount: 1, actualTotalMinor: 8000 });
  });

  it('keeps open rows first and purchased rows last inside a category', () => {
    const groups = groupItemsByCategory([
      item({ id: '1', status: 'purchased' }),
      item({ id: '2', status: 'pending' }),
      item({ id: '3', status: 'partially_purchased' }),
      item({ id: '4', status: 'unavailable' }),
      item({ id: '5', status: 'purchased' }),
    ], ['groceries']);

    // Pending and unavailable stay on top; purchased and partially purchased
    // sink in their original order.
    expect(groups[0]!.items.map((entry) => entry.id)).toEqual(['2', '4', '1', '3', '5']);
    expect(groups[0]).toMatchObject({ itemCount: 5, purchasedCount: 3 });
  });

  it('sorts a copy so the caller keeps the stored order', () => {
    const stored = [
      item({ id: '1', status: 'purchased' }),
      item({ id: '2', status: 'pending' }),
      item({ id: '3', status: 'unavailable' }),
    ];

    const sorted = sortItemsPurchasedLast(stored);

    expect(sorted.map((entry) => entry.id)).toEqual(['2', '3', '1']);
    expect(stored.map((entry) => entry.id)).toEqual(['1', '2', '3']);
  });

  it('counts partially purchased items as progress but excludes unavailable items', () => {
    expect(isPurchased('partially_purchased')).toBe(true);
    expect(isPurchased('unavailable')).toBe(false);

    const progress = listProgress([
      item({ id: '1', status: 'purchased', actualPriceMinor: 5000 }),
      item({ id: '2', status: 'partially_purchased', actualPriceMinor: 2500 }),
      item({ id: '3', status: 'unavailable' }),
    ], 12000);

    expect(progress).toEqual({
      total: 3,
      purchased: 2,
      pending: 1,
      actualTotalMinor: 7500,
      estimatedTotalMinor: 12000,
    });
  });

  it('moves finished category groups below unfinished ones', () => {
    const groups = groupItemsByCategory([
      item({ id: '1', categoryId: 'vegetables', status: 'purchased' }),
      item({ id: '2', categoryId: 'groceries', status: 'purchased' }),
      item({ id: '3', categoryId: 'groceries' }),
      item({ id: '4', categoryId: 'dairy', status: 'partially_purchased' }),
    ], ['vegetables', 'groceries', 'dairy']);

    const sorted = sortGroupsByProgress(groups);

    // Partially purchased groups are not finished, so they stay at the top.
    expect(sorted.map((group) => group.categoryId)).toEqual(['groceries', 'dairy', 'vegetables']);
    expect(isGroupComplete(sorted[0]!)).toBe(false);
    expect(isGroupComplete(sorted[1]!)).toBe(false);
    expect(isGroupComplete(sorted[2]!)).toBe(true);
  });
});
