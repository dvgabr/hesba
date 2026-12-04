import type { ItemStatus, ShoppingListItem } from '@/types';
import { sumMinor } from './money';

export interface CategoryGroup {
  categoryId: string;
  items: ShoppingListItem[];
  itemCount: number;
  purchasedCount: number;
  actualTotalMinor: number;
}

export interface ListProgress {
  total: number;
  purchased: number;
  pending: number;
  actualTotalMinor: number;
  estimatedTotalMinor: number;
}

export function isPurchased(status: ItemStatus): boolean {
  return status === 'purchased' || status === 'partially_purchased';
}

export function groupItemsByCategory(
  items: readonly ShoppingListItem[],
  categoryOrder: readonly string[] = [],
): CategoryGroup[] {
  const groups = new Map<string, ShoppingListItem[]>();
  for (const item of items) {
    const key = item.categoryId || 'other';
    const bucket = groups.get(key) ?? [];
    bucket.push(item);
    groups.set(key, bucket);
  }

  const order = [...categoryOrder, ...groups.keys()];
  const seen = new Set<string>();
  const result: CategoryGroup[] = [];
  for (const categoryId of order) {
    if (seen.has(categoryId)) continue;
    seen.add(categoryId);
    const bucket = groups.get(categoryId);
    if (!bucket) continue;
    result.push({
      categoryId,
      items: bucket,
      itemCount: bucket.length,
      purchasedCount: bucket.filter((item) => isPurchased(item.status)).length,
      actualTotalMinor: sumMinor(
        bucket.flatMap((item) => item.actualPriceMinor === undefined ? [] : [item.actualPriceMinor]),
      ),
    });
  }
  return result;
}

/**
 * A category group is finished only when every item is fully purchased. Partial
 * purchases still need attention, so they stay visible with unfinished groups.
 */
export function isGroupComplete(group: CategoryGroup): boolean {
  return group.itemCount > 0 && group.items.every((item) => item.status === 'purchased');
}

/**
 * Keeps unfinished categories at the top of a long list. Completed groups move
 * to the bottom but stay in their configured category order (stable sort).
 */
export function sortGroupsByProgress(groups: readonly CategoryGroup[]): CategoryGroup[] {
  return [...groups].sort(
    (a, b) => Number(isGroupComplete(a)) - Number(isGroupComplete(b)),
  );
}

export function listProgress(items: readonly ShoppingListItem[], estimatedTotalMinor = 0): ListProgress {
  const purchased = items.filter((item) => isPurchased(item.status)).length;
  return {
    total: items.length,
    purchased,
    pending: items.length - purchased,
    actualTotalMinor: sumMinor(
      items.flatMap((item) => item.actualPriceMinor === undefined ? [] : [item.actualPriceMinor]),
    ),
    estimatedTotalMinor,
  };
}
