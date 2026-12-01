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
} from '@/services/local/db';
import { unitPriceMinor } from '@/utils/money';
import { createId } from '@/utils/id';
import type { PurchaseFormValues } from '@/utils/validation';
import { assertItemEditable, assertListEditable } from '@/features/shopping-lists/conflicts';
import { purchaseDocumentId } from './idempotency';

const newestFirst = (a: Purchase, b: Purchase) => b.purchasedAt - a.purchasedAt;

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
        unitPriceMinor: hasPurchase ? unitPriceMinor(priceMinor, values.quantity) : undefined,
        purchasedAt: now,
        purchasedBy: uid,
        shoppingListId: listId,
        categoryId: item.categoryId,
        storeName: values.storeName,
        notes: values.notes,
      };

      if (hasPurchase) {
        data.purchases.unshift(purchase);

        const product = item.productId
          ? data.products.find((entry) => entry.id === item.productId)
          : undefined;
        if (product) {
          product.lastKnownPriceMinor = purchase.unitPriceMinor ?? 0;
          product.lastPurchasedAt = now;
          product.purchaseCount += 1;
          product.updatedAt = now;
        }
      }

      Object.assign(liveItem, {
        status: outcome,
        purchaseId: hasPurchase ? purchaseId : undefined,
        actualQuantity: hasPurchase ? values.quantity : 0,
        actualPriceMinor: priceMinor,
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
    });
    return intentId;
  } catch (error) {
    throw toAppError(error, 'Unable to save the purchase');
  }
}
