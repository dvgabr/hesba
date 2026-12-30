import type {
  NoteImage,
  Purchase,
  PurchaseIntent,
  PurchaseOutcome,
  ShoppingListItem,
} from '@/types';
import { AppError, toAppError } from '@/services/errors';
import { MAX_NOTE_IMAGES } from '@/utils/noteImages';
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

export function selectListPurchases(data: LocalData, listId: string): Purchase[] {
  return data.purchases.filter((purchase) => purchase.shoppingListId === listId);
}

export function selectPurchaseForItem(data: LocalData, itemId: string): Purchase | null {
  return data.purchases.find((purchase) => purchase.itemId === itemId) ?? null;
}

export function selectPurchaseIntentsForItem(data: LocalData, itemId: string): PurchaseIntent[] {
  return data.purchaseIntents
    .filter((intent) => intent.itemId === itemId)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function selectListPurchaseIntents(data: LocalData, listId: string): PurchaseIntent[] {
  return data.purchaseIntents
    .filter((intent) => intent.listId === listId)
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
  noteImages?: readonly NoteImage[];
}

export interface UpdatePurchaseInput {
  listId: string;
  item: ShoppingListItem;
  values: PurchaseFormValues;
  noteImages?: readonly NoteImage[];
}

export interface UpdatePurchaseResult {
  /** Files of pictures removed from the purchase note; delete after commit. */
  removedNoteImageFiles: string[];
}

function noteImageRows(images: readonly NoteImage[] | undefined, uid: string): NoteImage[] {
  const rows = (images ?? []).map((image) => ({ ...image, createdBy: image.createdBy || uid }));
  if (rows.length > MAX_NOTE_IMAGES) {
    throw new AppError('purchase/note-images', `A note holds up to ${MAX_NOTE_IMAGES} pictures.`);
  }
  return rows;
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
): Promise<UpdatePurchaseResult> {
  const { item, listId, values } = input;
  const images = noteImageRows(input.noteImages, uid);

  try {
    return await mutateLocalData((data) => {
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
      const keptIds = new Set(images.map((image) => image.id));
      const removedNoteImageFiles = (purchase.noteImages ?? [])
        .filter((image) => !keptIds.has(image.id))
        .map((image) => image.fileName);

      Object.assign(purchase, {
        quantity: values.quantity,
        totalPriceMinor: values.totalPrice,
        unitPriceMinor: values.unitPrice,
        storeName: values.storeName,
        notes: values.notes,
        noteImages: images.length > 0 ? images : undefined,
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
      return { removedNoteImageFiles };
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
    const images = noteImageRows(input.noteImages, uid);
    await mutateLocalData((data) => {
      // The guards and the idempotency check run first: an intent recorded
      // before them stayed 'processed' even when the finalize was refused, and
      // a retry then saw a purchase that never happened.
      const existing = data.purchases.find((purchase) => purchase.id === purchaseId);
      if (existing) return;

      const liveItem = data.items.find((entry) => entry.id === item.id && entry.listId === listId);
      const list = data.shoppingLists.find((entry) => entry.id === listId);
      if (!liveItem || !list) throw new AppError('purchase/missing', 'This shopping list item no longer exists.');
      assertListEditable(list.status);
      assertItemEditable(liveItem.status);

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
        noteImages: !hasPurchase && images.length > 0 ? images : undefined,
        status: 'processed',
        requestedBy: uid,
        createdAt: now,
        processedAt: now,
        purchaseId: hasPurchase ? purchaseId : undefined,
      };
      data.purchaseIntents.unshift(intent);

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
        noteImages: hasPurchase && images.length > 0 ? images : undefined,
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

export interface UndoPurchaseInput {
  listId: string;
  itemId: string;
}

/**
 * Takes a confirmed item back to "pending".
 *
 * The purchase record is removed, so the expense totals, the product's price
 * history and statistics all stop counting it, and the item is a plain open
 * row again with its own note kept. What was undone is written to the activity
 * log (name, total, quantity, store) so nothing disappears without a trace.
 * The whole change is one mutation: it is applied completely or not at all.
 *
 * When the undone purchase was the only one, the product keeps a manually
 * entered starting price and only drops a price that came from this purchase.
 */
export async function undoPurchase(
  _householdId: string,
  uid: string,
  input: UndoPurchaseInput,
): Promise<string[]> {
  const { listId, itemId } = input;
  try {
    return await mutateLocalData((data) => {
      const item = data.items.find((entry) => entry.id === itemId && entry.listId === listId);
      const list = data.shoppingLists.find((entry) => entry.id === listId);
      if (!item || !list) throw new AppError('purchase/missing', 'This shopping list item no longer exists.');
      assertListEditable(list.status);
      if (item.status === 'pending') {
        throw new AppError('purchase/not-finalized', 'This product is not confirmed, so there is nothing to undo.');
      }

      const purchase = item.purchaseId
        ? data.purchases.find((entry) => entry.id === item.purchaseId)
        : data.purchases.find((entry) => entry.itemId === item.id);
      if (item.status !== 'unavailable' && !purchase) {
        throw new AppError('purchase/record-missing', 'The purchase record for this product was not found.');
      }

      const now = Date.now();
      const undoneUnitPrice = purchase?.unitPriceMinor;
      const removedIntentFiles = data.purchaseIntents
        .filter((intent) =>
          purchase ? intent.purchaseId === purchase.id : intent.itemId === item.id && intent.outcome === 'unavailable',
        )
        .flatMap((intent) => (intent.noteImages ?? []).map((image) => image.fileName));
      const removedFiles = [
        ...new Set([
          ...(purchase?.noteImages ?? []).map((image) => image.fileName),
          ...removedIntentFiles,
        ]),
      ];

      if (purchase) {
        data.purchases = data.purchases.filter((entry) => entry.id !== purchase.id);
        data.purchaseIntents = data.purchaseIntents.filter((intent) => intent.purchaseId !== purchase.id);
      } else {
        data.purchaseIntents = data.purchaseIntents.filter(
          (intent) => !(intent.itemId === item.id && intent.outcome === 'unavailable'),
        );
      }

      const previousStatus = item.status;
      Object.assign(item, {
        status: 'pending',
        purchaseId: undefined,
        actualQuantity: undefined,
        actualPriceMinor: undefined,
        actualUnitPriceMinor: undefined,
        purchasedBy: undefined,
        purchasedAt: undefined,
        storeName: undefined,
        updatedAt: now,
        updatedBy: uid,
      });

      const product = item.productId
        ? data.products.find((entry) => entry.id === item.productId)
        : undefined;
      if (product && purchase) {
        const summary = summarizeProductPurchases(
          data.purchases.filter((entry) => entry.productId === product.id),
        );
        if (summary.purchaseCount > 0) {
          product.lastKnownPriceMinor = summary.lastKnownPriceMinor;
        } else if (product.lastKnownPriceMinor === undoneUnitPrice) {
          product.lastKnownPriceMinor = undefined;
        }
        product.lastPurchasedAt = summary.lastPurchasedAt;
        product.purchaseCount = summary.purchaseCount;
        product.updatedAt = now;
      }

      recalculateListTotals(data, list);
      list.updatedAt = now;
      list.updatedBy = uid;
      logActivity(data, 'purchase_undone', 'shoppingListItem', item.id, {
        name: item.productNameSnapshot,
        previousStatus,
        totalPriceMinor: purchase?.totalPriceMinor ?? 0,
        quantity: purchase?.quantity ?? 0,
        storeName: purchase?.storeName ?? null,
      });
      return removedFiles;
    }, ['purchases', 'purchaseIntents', 'items', 'shoppingLists', 'products', 'activityLogs']);
  } catch (error) {
    throw toAppError(error, 'Unable to undo the purchase');
  }
}
