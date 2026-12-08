import type { Category, ShoppingListItem } from '@/types';
import { toAppError } from '@/services/errors';
import {
  LOCAL_HOUSEHOLD_ID,
  logActivity,
  mutateLocalData,
  recalculateListTotals,
  type LocalData,
} from '@/services/local/db';
import { assertListEditable } from '@/features/shopping-lists/conflicts';
import { findCategoryByMention } from '@/utils/categoryMatch';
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
  /** Categories created because the user typed a new category name. */
  categoriesCreated: number;
}

export interface AddQuickEntriesOptions {
  /**
   * Stable id for the whole submit. Reusing it after a failed attempt makes the
   * write idempotent: already-written entries keep their deterministic item id
   * and are skipped instead of duplicated.
   */
  operationId?: string;
}

const NEW_CATEGORY_ICON = 'dots-horizontal';
const NEW_CATEGORY_COLOR = '#78909C';

function stableItemId(operationId: string, index: number): string {
  let hash = 5381;
  const source = `${operationId}:${index}`;
  for (let cursor = 0; cursor < source.length; cursor += 1) {
    hash = ((hash << 5) + hash + source.charCodeAt(cursor)) >>> 0;
  }
  return `qa-${hash.toString(36)}-${index}`;
}

/**
 * Resolves the typed category, creating it once per batch when it is new.
 * `findCategoryByMention` already sees categories created earlier in the batch
 * because they are pushed into the same `data.categories` array.
 */
function resolveCategoryId(
  data: LocalData,
  entry: ParsedQuickAddEntry,
  now: number,
  counts: { categoriesCreated: number },
): string | undefined {
  const mention = entry.category?.name?.trim();
  if (!mention || mention.length < 2 || mention.length > 60) return undefined;

  const existing = findCategoryByMention(data.categories, mention);
  if (existing) return existing.id;

  const category: Category = {
    id: createId(),
    householdId: LOCAL_HOUSEHOLD_ID,
    name: mention,
    icon: NEW_CATEGORY_ICON,
    color: NEW_CATEGORY_COLOR,
    isActive: true,
    isDefault: false,
    createdAt: now,
    updatedAt: now,
  };
  data.categories.push(category);
  logActivity(data, 'category_created', 'category', category.id, {
    name: category.name,
    quickAdd: true,
  });
  counts.categoriesCreated += 1;
  return category.id;
}

/**
 * Writes a parsed quick-add batch in one mutation:
 *
 * - explicit categories are reused or created, then assigned to the item;
 * - missing catalog products are created with the resolved category and unit;
 * - every line becomes a pending shopping-list item with its optional note;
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
  options: AddQuickEntriesOptions = {},
): Promise<QuickAddResult> {
  const result: QuickAddResult = {
    added: 0,
    withPrice: 0,
    productsCreated: 0,
    categoriesCreated: 0,
  };
  if (entries.length === 0) return result;

  try {
    await mutateLocalData((data) => {
      const list = data.shoppingLists.find((entry) => entry.id === listId);
      if (!list) throw new Error('This list no longer exists.');
      assertListEditable(list.status);

      const now = Date.now();
      const existingItemIds = new Set(data.items.map((item) => item.id));

      entries.forEach((entry, index) => {
        const itemId = options.operationId
          ? stableItemId(options.operationId, index)
          : createId();
        if (existingItemIds.has(itemId)) return;

        const explicitCategoryId = resolveCategoryId(data, entry, now, result);
        const normalized = normalizeText(entry.name);
        let product = findMatchingProduct(data.products, entry.name);

        if (!product) {
          const categoryId = explicitCategoryId ?? entry.categoryId;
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
          categoryId: explicitCategoryId ?? product.categoryId,
          notes: entry.note,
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
          note: entry.note ?? null,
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
    }, ['categories', 'products', 'items', 'shoppingLists', 'activityLogs']);
    return result;
  } catch (error) {
    throw toAppError(error, 'Unable to quick add these products');
  }
}
