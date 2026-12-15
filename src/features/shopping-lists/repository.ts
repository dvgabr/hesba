import type { ItemStatus, ListStatus, Product, ShoppingList, ShoppingListItem } from '@/types';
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
import { normalizeText } from '@/utils/search';
import type { ItemFormValues, ListFormValues } from '@/utils/validation';
import { assertItemEditable, assertListEditable } from './conflicts';
import type { ImportedListInput } from './transfer';

/**
 * The store mutates rows in place (`recalculateListTotals` and friends), so a
 * selector that returned the stored objects would hand memoized cards the same
 * prop identity after an update and React would skip their re-render. Copying
 * each row here means a changed list is a changed prop, while the snapshot
 * cache keeps unchanged reads referentially stable.
 */
function sortLists(lists: readonly ShoppingList[]): ShoppingList[] {
  return lists
    .map((list) => ({ ...list }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

function sortItems(items: readonly ShoppingListItem[]): ShoppingListItem[] {
  return [...items].sort((a, b) => a.addedAt - b.addedAt || a.id.localeCompare(b.id));
}

/** Pure selectors shared by `useLocalQuery` consumers. */
export function selectShoppingLists(data: LocalData, status?: ListStatus): ShoppingList[] {
  return sortLists(status ? data.shoppingLists.filter((list) => list.status === status) : data.shoppingLists);
}

export function selectShoppingList(data: LocalData, listId: string): ShoppingList | null {
  return data.shoppingLists.find((list) => list.id === listId) ?? null;
}

export function selectListItems(data: LocalData, listId: string): ShoppingListItem[] {
  return sortItems(data.items.filter((item) => item.listId === listId));
}

export interface ListDetailSnapshot {
  list: ShoppingList | null;
  items: ShoppingListItem[];
}

export function selectListDetail(data: LocalData, listId: string): ListDetailSnapshot {
  return {
    list: selectShoppingList(data, listId),
    items: selectListItems(data, listId),
  };
}

export function watchShoppingLists(
  _householdId: string,
  listener: (lists: ShoppingList[]) => void,
  status?: ListStatus,
  onError?: (error: unknown) => void,
): () => void {
  return watchLocalRows(
    (data) => data.shoppingLists,
    (lists) => listener(sortLists(status ? lists.filter((list) => list.status === status) : lists)),
    onError,
  );
}

export function watchShoppingList(
  _householdId: string,
  listId: string,
  listener: (list: ShoppingList | null) => void,
  onError?: (error: unknown) => void,
): () => void {
  return watchLocalRows(
    (data) => data.shoppingLists,
    (lists) => listener(lists.find((list) => list.id === listId) ?? null),
    onError,
  );
}

export function watchListItems(
  _householdId: string,
  listId: string,
  listener: (items: ShoppingListItem[]) => void,
  onError?: (error: unknown) => void,
): () => void {
  return watchLocalRows(
    (data) => data.items,
    (items) => listener(sortItems(items.filter((item) => item.listId === listId))),
    onError,
  );
}

export async function createShoppingList(
  _householdId: string,
  uid: string,
  values: ListFormValues,
): Promise<string> {
  const id = createId();
  try {
    await mutateLocalData((data) => {
      const now = Date.now();
      data.shoppingLists.unshift({
        id,
        householdId: LOCAL_HOUSEHOLD_ID,
        name: values.name,
        description: values.description,
        shoppingDate: values.shoppingDate,
        status: values.status,
        createdBy: uid,
        createdAt: now,
        updatedAt: now,
        updatedBy: uid,
        completedAt: values.status === 'completed' ? now : undefined,
        itemCount: 0,
        purchasedCount: 0,
        estimatedTotalMinor: 0,
        actualTotalMinor: 0,
      });
      logActivity(data, 'list_created', 'shoppingList', id, { name: values.name });
    }, ['shoppingLists', 'activityLogs']);
    return id;
  } catch (error) {
    throw toAppError(error, 'Unable to create the list');
  }
}

/**
 * Imports a list file in a single mutation so the list, its items and any
 * missing catalog products appear together. Products are reused by normalized
 * name; purchase fields are never created here, keeping expenses intact.
 */
export async function importShoppingList(
  _householdId: string,
  uid: string,
  values: ImportedListInput,
): Promise<string> {
  const id = createId();
  try {
    await mutateLocalData((data) => {
      const now = Date.now();
      const list: ShoppingList = {
        id,
        householdId: LOCAL_HOUSEHOLD_ID,
        name: values.name,
        description: values.description,
        shoppingDate: values.shoppingDate,
        status: values.status,
        createdBy: uid,
        createdAt: now,
        updatedAt: now,
        updatedBy: uid,
        completedAt: undefined,
        itemCount: 0,
        purchasedCount: 0,
        estimatedTotalMinor: 0,
        actualTotalMinor: 0,
      };
      data.shoppingLists.unshift(list);

      for (const [index, input] of values.items.entries()) {
        const normalized = normalizeText(input.productName);
        let product: Product | undefined = data.products.find(
          (row) =>
            (row.normalizedNames ?? []).includes(normalized) ||
            normalizeText(row.name) === normalized,
        );

        if (!product) {
          product = {
            id: createId(),
            householdId: LOCAL_HOUSEHOLD_ID,
            name: input.productName,
            normalizedNames: [normalized],
            categoryId: input.categoryId,
            defaultUnit: input.unit,
            customUnit: input.customUnit,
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
        }

        data.items.push({
          id: createId(),
          householdId: LOCAL_HOUSEHOLD_ID,
          listId: id,
          productId: product.id,
          productNameSnapshot: input.productName,
          quantity: input.quantity,
          unit: input.unit,
          customUnit: input.customUnit,
          categoryId: input.categoryId,
          notes: input.notes,
          status: 'pending',
          addedBy: uid,
          addedAt: now + index,
          updatedAt: now + index,
          updatedBy: uid,
        });
      }

      recalculateListTotals(data, list);
      logActivity(data, 'list_created', 'shoppingList', id, {
        name: values.name,
        imported: true,
        itemCount: values.items.length,
      });
    }, ['shoppingLists', 'items', 'products', 'activityLogs']);
    return id;
  } catch (error) {
    throw toAppError(error, 'Unable to import the list');
  }
}

export async function updateShoppingList(
  _householdId: string,
  listId: string,
  uid: string,
  values: ListFormValues,
): Promise<void> {
  try {
    await mutateLocalData((data) => {
      const list = data.shoppingLists.find((entry) => entry.id === listId);
      if (!list) throw new AppError('list/missing', 'This list no longer exists.');
      assertListEditable(list.status as ListStatus);
      const now = Date.now();
      Object.assign(list, {
        name: values.name,
        description: values.description,
        shoppingDate: values.shoppingDate,
        status: values.status,
        completedAt: values.status === 'completed' ? list.completedAt ?? now : undefined,
        updatedAt: now,
        updatedBy: uid,
      });
      logActivity(data, 'list_updated', 'shoppingList', listId, { name: values.name });
    }, ['shoppingLists', 'activityLogs']);
  } catch (error) {
    throw toAppError(error, 'Unable to update the list');
  }
}

export async function setListStatus(
  _householdId: string,
  listId: string,
  uid: string,
  status: ListStatus,
): Promise<void> {
  try {
    await mutateLocalData((data) => {
      const list = data.shoppingLists.find((entry) => entry.id === listId);
      if (!list) throw new AppError('list/missing', 'This list no longer exists.');
      const now = Date.now();
      list.status = status;
      list.completedAt = status === 'completed' ? list.completedAt ?? now : undefined;
      list.updatedAt = now;
      list.updatedBy = uid;
      logActivity(data, status === 'archived' ? 'list_archived' : 'list_updated', 'shoppingList', listId, { status });
    }, ['shoppingLists', 'activityLogs']);
  } catch (error) {
    throw toAppError(error, 'Unable to change the list status');
  }
}

export async function deleteShoppingList(_householdId: string, listId: string): Promise<void> {
  try {
    await mutateLocalData((data) => {
      const list = data.shoppingLists.find((entry) => entry.id === listId);
      if (!list) return;
      const finalized = data.items.some((item) => item.listId === listId && item.status !== 'pending');
      if (finalized) {
        throw new AppError('list/has-purchases', 'Archive this list instead of deleting recorded purchases.');
      }
      data.shoppingLists = data.shoppingLists.filter((entry) => entry.id !== listId);
      data.items = data.items.filter((item) => item.listId !== listId);
      data.purchaseIntents = data.purchaseIntents.filter((intent) => intent.listId !== listId);
    }, ['shoppingLists', 'items', 'purchaseIntents']);
  } catch (error) {
    throw toAppError(error, 'Unable to delete the list');
  }
}

export async function addListItem(
  _householdId: string,
  listId: string,
  uid: string,
  values: ItemFormValues,
): Promise<string> {
  const id = createId();
  try {
    await mutateLocalData((data) => {
      const list = data.shoppingLists.find((entry) => entry.id === listId);
      if (!list) throw new AppError('list/missing', 'This list no longer exists.');
      assertListEditable(list.status as ListStatus);
      const now = Date.now();
      data.items.push({
        id,
        householdId: LOCAL_HOUSEHOLD_ID,
        listId,
        productId: values.productId,
        productNameSnapshot: values.productNameSnapshot,
        quantity: values.quantity,
        unit: values.unit,
        customUnit: values.customUnit,
        categoryId: values.categoryId,
        notes: values.notes,
        status: 'pending',
        addedBy: uid,
        addedAt: now,
        updatedAt: now,
        updatedBy: uid,
      });
      recalculateListTotals(data, list);
      // The lists index sorts by updatedAt, so an edit that only touches an
      // item has to move the list or the change is invisible on the index.
      list.updatedAt = now;
      list.updatedBy = uid;
      logActivity(data, 'item_added', 'shoppingListItem', id, {
        name: values.productNameSnapshot,
        quantity: values.quantity,
      });
    }, ['items', 'shoppingLists', 'activityLogs']);
    return id;
  } catch (error) {
    throw toAppError(error, 'Unable to add the product');
  }
}

/** Audit-safe item edit: the product name and all purchase fields stay immutable. */
export async function updateListItem(
  _householdId: string,
  listId: string,
  itemId: string,
  uid: string,
  values: ItemFormValues,
): Promise<void> {
  try {
    await mutateLocalData((data) => {
      const item = data.items.find((entry) => entry.id === itemId && entry.listId === listId);
      if (!item) throw new AppError('item/missing', 'This product no longer exists.');
      assertItemEditable(item.status as ItemStatus);
      const list = data.shoppingLists.find((entry) => entry.id === listId);
      if (list) assertListEditable(list.status as ListStatus);
      const now = Date.now();
      Object.assign(item, {
        quantity: values.quantity,
        unit: values.unit,
        customUnit: values.customUnit,
        categoryId: values.categoryId,
        notes: values.notes,
        updatedAt: now,
        updatedBy: uid,
      });
      if (list) {
        recalculateListTotals(data, list);
        list.updatedAt = now;
        list.updatedBy = uid;
      }
      logActivity(data, 'item_updated', 'shoppingListItem', itemId, { name: item.productNameSnapshot });
    }, ['items', 'shoppingLists', 'activityLogs']);
  } catch (error) {
    throw toAppError(error, 'Unable to update the product');
  }
}

export async function deleteListItem(
  _householdId: string,
  listId: string,
  itemId: string,
  uid: string,
): Promise<void> {
  try {
    await mutateLocalData((data) => {
      const item = data.items.find((entry) => entry.id === itemId && entry.listId === listId);
      if (!item) return;
      assertItemEditable(item.status as ItemStatus);
      const list = data.shoppingLists.find((entry) => entry.id === listId);
      if (list) assertListEditable(list.status as ListStatus);
      data.items = data.items.filter((entry) => entry.id !== itemId);
      if (list) {
        recalculateListTotals(data, list);
        list.updatedAt = Date.now();
        list.updatedBy = uid;
      }
      logActivity(data, 'item_removed', 'shoppingListItem', itemId, { name: item.productNameSnapshot });
    }, ['items', 'shoppingLists', 'activityLogs']);
  } catch (error) {
    throw toAppError(error, 'Unable to remove the product');
  }
}
