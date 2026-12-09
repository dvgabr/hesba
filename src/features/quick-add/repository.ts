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
import { createProductMatcher } from './matching';

export interface QuickAddResult {
  /** Items added to the list. */
  added: number;
  /** Entries that carried a price, stored as an expected price. */
  withPrice: number;
  /** Products created in the catalog because no match existed. */
  productsCreated: number;
  /** Categories created because the user typed a new category name. */
  categoriesCreated: number;
  /**
   * The ids just written. A batch is undoable from the screen that saved it,
   * so the caller never has to guess which rows came from this submit.
   */
  itemIds: string[];
  createdProductIds: string[];
  createdCategoryIds: string[];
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
  counts: { categoriesCreated: number; createdCategoryIds: string[] },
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
  counts.createdCategoryIds.push(category.id);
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
    itemIds: [],
    createdProductIds: [],
    createdCategoryIds: [],
  };
  if (entries.length === 0) return result;

  try {
    await mutateLocalData((data) => {
      const list = data.shoppingLists.find((entry) => entry.id === listId);
      if (!list) throw new Error('This list no longer exists.');
      assertListEditable(list.status);

      const now = Date.now();
      const existingItemIds = new Set(data.items.map((item) => item.id));
      // One index for the whole batch; products created below are added to it
      // so later lines reuse them exactly like the old per-line lookup did.
      const matcher = createProductMatcher(data.products);

      entries.forEach((entry, index) => {
        const itemId = options.operationId
          ? stableItemId(options.operationId, index)
          : createId();
        if (existingItemIds.has(itemId)) return;

        const explicitCategoryId = resolveCategoryId(data, entry, now, result);
        const normalized = normalizeText(entry.name);
        let product = matcher.find(entry.name);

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
          matcher.add(product);
          result.productsCreated += 1;
          result.createdProductIds.push(product.id);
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
        result.itemIds.push(itemId);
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

export interface UndoQuickAddOptions {
  listId: string;
  /** Ids returned by the matching `addQuickEntries` call. */
  itemIds: readonly string[];
  /** Catalog rows that batch created, if the caller kept them. */
  productIds?: readonly string[];
  categoryIds?: readonly string[];
}

/**
 * Removes exactly what one quick-add batch wrote.
 *
 * The item ids are the deterministic ones the batch produced, so an undo can
 * never take a neighbouring row with it. A product or category the batch
 * created is dropped too, but only while nothing else references it: a product
 * that was reused, or that another item or purchase already points at, stays.
 */
export async function undoQuickEntries(
  uid: string,
  options: UndoQuickAddOptions,
): Promise<{ removed: number; productsRemoved: number; categoriesRemoved: number }> {
  const itemIds = new Set(options.itemIds);
  const result = { removed: 0, productsRemoved: 0, categoriesRemoved: 0 };
  if (itemIds.size === 0) return result;

  await mutateLocalData((data) => {
    const before = data.items.length;
    data.items = data.items.filter((item) => !itemIds.has(item.id));
    result.removed = before - data.items.length;
    if (result.removed === 0) return;

    for (const productId of options.productIds ?? []) {
      const used =
        data.items.some((item) => item.productId === productId) ||
        data.purchases.some((purchase) => purchase.productId === productId) ||
        data.purchaseIntents.some((intent) => intent.productId === productId);
      if (used) continue;
      const size = data.products.length;
      data.products = data.products.filter((product) => product.id !== productId);
      if (data.products.length < size) result.productsRemoved += 1;
    }

    for (const categoryId of options.categoryIds ?? []) {
      const used =
        data.items.some((item) => item.categoryId === categoryId) ||
        data.products.some((product) => product.categoryId === categoryId);
      if (used) continue;
      const category = data.categories.find((entry) => entry.id === categoryId);
      if (!category || category.isDefault) continue;
      data.categories = data.categories.filter((entry) => entry.id !== categoryId);
      result.categoriesRemoved += 1;
    }

    const list = data.shoppingLists.find((entry) => entry.id === options.listId);
    if (list) {
      const now = Date.now();
      recalculateListTotals(data, list);
      list.updatedAt = now;
      list.updatedBy = uid;
    }
    logActivity(data, 'item_removed', 'shoppingList', options.listId, {
      count: result.removed,
      quickAdd: true,
      undo: true,
    });
  }, ['categories', 'products', 'items', 'shoppingLists', 'activityLogs']);

  return result;
}
