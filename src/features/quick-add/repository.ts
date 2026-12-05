import type { ShoppingListItem } from '@/types';
import { toAppError } from '@/services/errors';
import {
  LOCAL_HOUSEHOLD_ID,
  logActivity,
  mutateLocalData,
  recalculateListTotals,
} from '@/services/local/db';
import { assertListEditable } from '@/features/shopping-lists/conflicts';
import { createId } from '@/utils/id';
import type { ParsedQuickAddEntry } from '@/utils/quickAdd';
import { normalizeText } from '@/utils/search';
import { findMatchingProduct } from './matching';

export interface QuickAddResult {
  /** Items added to the list. */
  added: number;
  /** Entries that carried a price, stored as an expected price. */
  withPrice: number;
  /** Products created in the catalog because no match existed. */
  productsCreated: number;
}

/**
 * Writes a parsed quick-add batch in one mutation:
 *
 * - missing catalog products are created with the inferred category and unit;
 * - every line becomes a pending shopping-list item;
 * - a typed price is stored as the item's expected price (and included in the
 *   list estimate) instead of finalizing a purchase. Purchases stay a deliberate
 *   admin action from the list/purchase screen, so quick add can never create an
 *   expense by accident.
 */
export async function addQuickEntries(
  _householdId: string,
  listId: string,
  uid: string,
  entries: readonly ParsedQuickAddEntry[],
): Promise<QuickAddResult> {
  const result: QuickAddResult = { added: 0, withPrice: 0, productsCreated: 0 };
  if (entries.length === 0) return result;

  try {
    await mutateLocalData((data) => {
      const list = data.shoppingLists.find((entry) => entry.id === listId);
      if (!list) throw new Error('This list no longer exists.');
      assertListEditable(list.status);

      const now = Date.now();
      const categoryIds = new Set(data.categories.map((category) => category.id));

      entries.forEach((entry, index) => {
        const normalized = normalizeText(entry.name);
        let product = findMatchingProduct(data.products, entry.name);

        if (!product) {
          const categoryId = categoryIds.has(entry.categoryId) ? entry.categoryId : 'other';
          product = {
            id: createId(),
            householdId: LOCAL_HOUSEHOLD_ID,
            name: entry.name,
            normalizedNames: normalized ? [normalized] : [],
            categoryId,
            defaultUnit: entry.unit,
            imageUrl: undefined,
            lastKnownPriceMinor: undefined,
            lastPurchasedAt: undefined,
            createdBy: uid,
            createdAt: now,
            updatedAt: now,
            isActive: true,
            purchaseCount: 0,
          };
          data.products.push(product);
          result.productsCreated += 1;
        }

        const itemId = createId();
        const timestamp = now + index;
        const unit = entry.unitExplicit ? entry.unit : product.defaultUnit;
        const expectedPriceMinor = entry.totalPriceMinor;

        const item: ShoppingListItem = {
          id: itemId,
          householdId: LOCAL_HOUSEHOLD_ID,
          listId,
          productId: product.id,
          productNameSnapshot: entry.name,
          quantity: entry.quantity,
          unit,
          categoryId: product.categoryId,
          status: 'pending',
          addedBy: uid,
          addedAt: timestamp,
          updatedAt: timestamp,
          updatedBy: uid,
        };

        if (typeof expectedPriceMinor === 'number' && expectedPriceMinor > 0) {
          item.expectedPriceMinor = expectedPriceMinor;
        }

        data.items.push(item);
        logActivity(data, 'item_added', 'shoppingListItem', itemId, {
          name: entry.name,
          quantity: entry.quantity,
          expectedPriceMinor: expectedPriceMinor ?? null,
          quickAdd: true,
        });

        result.added += 1;
        if (typeof expectedPriceMinor === 'number') result.withPrice += 1;
      });

      recalculateListTotals(data, list);
      list.updatedAt = now;
      list.updatedBy = uid;
    });
    return result;
  } catch (error) {
    throw toAppError(error, 'Unable to quick add these products');
  }
}
