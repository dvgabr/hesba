import type { ShoppingListItem } from '@/types';
import { groupItemsByCategory, isGroupComplete, isPurchased, listProgress, sortGroupsByProgress } from '../shopping';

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
