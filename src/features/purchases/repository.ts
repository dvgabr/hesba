import type {
  Purchase,
  PurchaseIntent,
  PurchaseOutcome,
  ShoppingListItem,
} from '@/types';
import { AppError, toAppError } from '@/services/errors';
import {
  LOCAL_HOUSEHOLD_ID,
  logActivity,
  mutateLocalData,
  recalculateListTotals,
  watchLocalRows,
  type LocalData,
} from '@/services/local/db';
import { createId } from '@/utils/id';
import type { PurchaseFormValues } from '@/utils/validation';
import { assertItemEditable, assertListEditable } from '@/features/shopping-lists/conflicts';
import { purchaseDocumentId } from './idempotency';
import { summarizeProductPurchases } from './productSummary';

const newestFirst = (a: Purchase, b: Purchase) => b.purchasedAt - a.purchasedAt;

/** Pure selectors shared by `useLocalQuery` consumers. */
export function selectAllPurchases(data: LocalData): Purchase[] {
  return [...data.purchases].sort(newestFirst);
}

export function selectPurchasesInRange(data: LocalData, start: number, end: number): Purchase[] {
  return data.purchases
    .filter((purchase) => purchase.purchasedAt >= start && purchase.purchasedAt < end)
    .sort(newestFirst);
}

export function selectRecentPurchases(data: LocalData, max: number): Purchase[] {
  return [...data.purchases].sort(newestFirst).slice(0, max);
}

export function selectProductPurchases(data: LocalData, productId: string): Purchase[] {
  return data.purchases
    .filter((purchase) => purchase.productId === productId)
    .sort(newestFirst);
}

export function selectPurchaseForItem(data: LocalData, itemId: string): Purchase | null {
  return data.purchases.find((purchase) => purchase.itemId === itemId) ?? null;
}

export function selectPurchaseIntentsForItem(data: LocalData, itemId: string): PurchaseIntent[] {
  return data.purchaseIntents
    .filter((intent) => intent.itemId === itemId)
    .sort((a, b) => b.createdAt - a.createdAt);
}

/** Rewrites the catalog summary from purchase history after a purchase change. */
function refreshProductSummary(
  data: { purchases: Purchase[]; products: { id: string; lastKnownPriceMinor?: number; lastPurchasedAt?: number; purchaseCount: number; updatedAt: number }[] },
  productId: string | undefined,
  now: number,
): void {
  if (!productId) return;
  const product = data.products.find((entry) => entry.id === productId);
  if (!product) return;
  const summary = summarizeProductPurchases(
    data.purchases.filter((purchase) => purchase.productId === productId),
  );
  product.lastKnownPriceMinor = summary.lastKnownPriceMinor;
  product.lastPurchasedAt = summary.lastPurchasedAt;
  product.purchaseCount = summary.purchaseCount;
  product.updatedAt = now;
}

export function watchPurchasesInRange(
  _householdId: string,
  start: number,
  end: number,
  listener: (purchases: Purchase[]) => void,
  onError?: (error: unknown) => void,
): () => void {
  return watchLocalRows(
    (data) => data.purchases,
    (purchases) => listener(
      purchases.filter((purchase) => purchase.purchasedAt >= start && purchase.purchasedAt < end).sort(newestFirst),
    ),
    onError,
  );
}

/** Used by reports that must discover which months actually have records. */
export function watchAllPurchases(
  _householdId: string,
  listener: (purchases: Purchase[]) => void,
  onError?: (error: unknown) => void,
): () => void {
  return watchLocalRows(
    (data) => data.purchases,
    (purchases) => listener([...purchases].sort(newestFirst)),
    onError,
  );
}

export function watchProductPurchases(
  _householdId: string,
  productId: string,
  listener: (purchases: Purchase[]) => void,
  onError?: (error: unknown) => void,
): () => void {
  return watchLocalRows(
    (data) => data.purchases,
    (purchases) => listener(purchases.filter((purchase) => purchase.productId === productId).sort(newestFirst)),
    onError,
  );
}

export function watchRecentPurchases(
  _householdId: string,
  max = 5,
  listener: (purchases: Purchase[]) => void,
  onError?: (error: unknown) => void,
): () => void {
  return watchLocalRows(
    (data) => data.purchases,
    (purchases) => listener([...purchases].sort(newestFirst).slice(0, max)),
    onError,
  );
}

export function watchPurchaseForItem(
  _householdId: string,
  itemId: string,
  listener: (purchase: Purchase | null) => void,
  onError?: (error: unknown) => void,
): () => void {
  return watchLocalRows(
    (data) => data.purchases,
    (purchases) => listener(purchases.find((purchase) => purchase.itemId === itemId) ?? null),
    onError,
  );
}

export function watchPurchaseIntentsForItem(
  _householdId: string,
  itemId: string,
  listener: (intents: PurchaseIntent[]) => void,
  onError?: (error: unknown) => void,
): () => void {
  return watchLocalRows(
    (data) => data.purchaseIntents,
    (intents) => listener(
      intents
        .filter((intent) => intent.itemId === itemId)
        .sort((a, b) => b.createdAt - a.createdAt),
    ),
    onError,
  );
}

export interface CreatePurchaseIntentInput {
  listId: string;
  item: ShoppingListItem;
  values: PurchaseFormValues;
}

export interface UpdatePurchaseInput {
  listId: string;
  item: ShoppingListItem;
  values: PurchaseFormValues;
}

/**
 * Corrects a finalized purchase in place. The previous total is retained on the
 * record and every correction is written to the activity log, so financial
 * history stays auditable without creating a duplicate expense.
 */
export async function updatePurchase(
  _householdId: string,
  uid: string,
  input: UpdatePurchaseInput,
): Promise<void> {
  const { item, listId, values } = input;

  try {
    await mutateLocalData((data) => {
      const liveItem = data.items.find((entry) => entry.id === item.id && entry.listId === listId);
      const list = data.shoppingLists.find((entry) => entry.id === listId);
      if (!liveItem || !list) throw new AppError('purchase/missing', 'This shopping list item no longer exists.');
      assertListEditable(list.status);
      if (liveItem.status === 'pending') {
        throw new AppError('purchase/not-finalized', 'Finalize this product before editing its purchase.');
      }
      if (liveItem.status === 'unavailable') {
        throw new AppError('purchase/unavailable', 'An unavailable product has no purchase to edit.');
      }

      const purchase = liveItem.purchaseId
        ? data.purchases.find((entry) => entry.id === liveItem.purchaseId)
        : data.purchases.find((entry) => entry.itemId === liveItem.id);
      if (!purchase) {
        throw new AppError('purchase/record-missing', 'The purchase record for this product was not found.');
      }

      const now = Date.now();
      const previousTotal = purchase.totalPriceMinor;
      const previousUnitPrice = purchase.unitPriceMinor;

      Object.assign(purchase, {
        quantity: values.quantity,
        totalPriceMinor: values.totalPrice,
        unitPriceMinor: values.unitPrice,
        storeName: values.storeName,
        notes: values.notes,
        previousTotalPriceMinor: previousTotal,
        previousUnitPriceMinor: previousUnitPrice,
        correctedAt: now,
      });

      Object.assign(liveItem, {
        actualQuantity: values.quantity,
        actualPriceMinor: values.totalPrice,
        actualUnitPriceMinor: values.unitPrice,
        storeName: values.storeName,
        updatedAt: now,
        updatedBy: uid,
      });

      refreshProductSummary(data, liveItem.productId, now);

      recalculateListTotals(data, list);
      list.updatedAt = now;
      list.updatedBy = uid;
      logActivity(data, 'purchase_corrected', 'purchase', purchase.id, {
        previousTotalPriceMinor: previousTotal,
        totalPriceMinor: values.totalPrice,
        unitPriceMinor: values.unitPrice,
        quantity: values.quantity,
      });
    }, ['purchases', 'items', 'shoppingLists', 'products', 'activityLogs']);
  } catch (error) {
    throw toAppError(error, 'Unable to update the purchase');
  }
}

/**
 * Local equivalent of the former server-owned purchase command. The item ID is
 * the idempotency key, so a retry with a fresh intent cannot create a second
 * purchase or inflate household expenses.
 */
export async function createPurchaseIntent(
  _householdId: string,
  uid: string,
  input: CreatePurchaseIntentInput,
): Promise<string> {
  const { item, listId, values } = input;
  const intentId = createId();
  const purchaseId = purchaseDocumentId(item.id, intentId);
  const outcome: PurchaseOutcome = values.outcome;
  const hasPurchase = outcome !== 'unavailable';

  try {
    await mutateLocalData((data) => {
      const now = Date.now();
      const intent: PurchaseIntent = {
        id: intentId,
        householdId: LOCAL_HOUSEHOLD_ID,
        listId,
        itemId: item.id,
        productId: item.productId,
        productNameSnapshot: item.productNameSnapshot,
        outcome,
        quantity: hasPurchase ? values.quantity : 0,
        requestedQuantity: item.quantity,
        unit: item.unit,
        customUnit: item.customUnit,
        totalPriceMinor: hasPurchase ? values.totalPrice : 0,
        categoryId: item.categoryId,
        storeName: values.storeName,
        notes: values.notes,
        status: 'processed',
        requestedBy: uid,
        createdAt: now,
        processedAt: now,
        purchaseId: hasPurchase ? purchaseId : undefined,
      };
      data.purchaseIntents.unshift(intent);

      const existing = data.purchases.find((purchase) => purchase.id === purchaseId);
      if (existing) return;

      const liveItem = data.items.find((entry) => entry.id === item.id && entry.listId === listId);
      const list = data.shoppingLists.find((entry) => entry.id === listId);
      if (!liveItem || !list) throw new AppError('purchase/missing', 'This shopping list item no longer exists.');
      assertListEditable(list.status);
      assertItemEditable(liveItem.status);

      const priceMinor = hasPurchase ? values.totalPrice : 0;
      const unitPrice = hasPurchase ? values.unitPrice : undefined;
      const purchase: Purchase = {
        id: purchaseId,
        householdId: LOCAL_HOUSEHOLD_ID,
        operationId: `purchase:${purchaseId}`,
        itemId: item.id,
        outcome,
        productId: item.productId,
        productNameSnapshot: item.productNameSnapshot,
        quantity: hasPurchase ? values.quantity : 0,
        unit: item.unit,
        customUnit: item.customUnit,
        totalPriceMinor: priceMinor,
        unitPriceMinor: unitPrice,
        purchasedAt: now,
        purchasedBy: uid,
        shoppingListId: listId,
        categoryId: item.categoryId,
        storeName: values.storeName,
        notes: values.notes,
      };

      if (hasPurchase) {
        data.purchases.unshift(purchase);
        refreshProductSummary(data, item.productId, now);
      }

      Object.assign(liveItem, {
        status: outcome,
        purchaseId: hasPurchase ? purchaseId : undefined,
        actualQuantity: hasPurchase ? values.quantity : 0,
        actualPriceMinor: priceMinor,
        actualUnitPriceMinor: unitPrice,
        purchasedBy: hasPurchase ? uid : undefined,
        purchasedAt: hasPurchase ? now : undefined,
        storeName: values.storeName,
        updatedAt: now,
        updatedBy: uid,
      });

      recalculateListTotals(data, list);
      list.updatedAt = now;
      list.updatedBy = uid;
      logActivity(
        data,
        hasPurchase ? 'purchase_finalized' : 'item_unavailable',
        'purchase',
        hasPurchase ? purchaseId : intentId,
        { outcome, totalPriceMinor: priceMinor },
      );
    }, ['purchaseIntents', 'purchases', 'items', 'shoppingLists', 'products', 'activityLogs']);
    return intentId;
  } catch (error) {
    throw toAppError(error, 'Unable to save the purchase');
  }
}
