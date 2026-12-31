import type {
  ItemStatus,
  ListStatus,
  NoteImage,
  Product,
  ShoppingList,
  ShoppingListItem,
  TemplateRepeat,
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
import { localIsoDate } from '@/utils/dates';
import { nextTemplateDate, templateItemsFrom } from '@/utils/listTemplates';
import { productMatchesAnyName } from '@/features/products/productMatching';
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
    // A template is a blueprint, not a list: it never appears among the lists.
    .filter((list) => list.isTemplate !== true)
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

/** Templates, newest first. Kept apart from the lists screens. */
function sortTemplates(lists: readonly ShoppingList[]): ShoppingList[] {
  return lists
    .filter((list) => list.isTemplate === true)
    .map((list) => ({ ...list }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function selectTemplates(data: LocalData): ShoppingList[] {
  return sortTemplates(data.shoppingLists);
}

export function watchTemplates(
  listener: (templates: ShoppingList[]) => void,
  onError?: (error: unknown) => void,
): () => void {
  return watchLocalRows(
    (data) => data.shoppingLists,
    (lists) => listener(sortTemplates(lists)),
    onError,
  );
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
        let product: Product | undefined = data.products.find((row) =>
          productMatchesAnyName(row, [input.productName]),
        );

        if (!product) {
          product = {
            id: createId(),
            householdId: LOCAL_HOUSEHOLD_ID,
            name: input.productName,
            normalizedNames: normalized ? [normalized] : [],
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
  noteImages: readonly NoteImage[] = [],
): Promise<string> {
  const id = createId();
  const images = noteImages.map((image) => ({ ...image, createdBy: image.createdBy || uid }));
  try {
    await mutateLocalData((data) => {
      const list = data.shoppingLists.find((entry) => entry.id === listId);
      if (!list) throw new AppError('list/missing', 'This list no longer exists.');
      assertListEditable(list.status as ListStatus);
      if (images.length > MAX_NOTE_IMAGES) {
        throw new AppError('item/note-images', `A note holds up to ${MAX_NOTE_IMAGES} pictures.`);
      }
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
        noteImages: images.length > 0 ? images : undefined,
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

/**
 * Attaches one already-saved picture to a list item's note.
 *
 * The picture belongs to the item, not to the catalogue product: the same
 * product can sit on two lists with different notes and different pictures, and
 * deleting the item (or the list) takes its pictures with it. The file is copied
 * into the app's folder first, so this only stores the row.
 */
export async function addItemNoteImage(
  _householdId: string,
  listId: string,
  itemId: string,
  uid: string,
  image: Omit<NoteImage, 'createdBy'>,
): Promise<NoteImage> {
  try {
    return await mutateLocalData((data) => {
      const item = data.items.find((entry) => entry.id === itemId && entry.listId === listId);
      if (!item) throw new AppError('item/missing', 'This product no longer exists.');
      assertItemEditable(item.status as ItemStatus);
      const rows = item.noteImages ?? [];
      if (rows.length >= MAX_NOTE_IMAGES) {
        throw new AppError('item/note-images', `A note holds up to ${MAX_NOTE_IMAGES} pictures.`);
      }
      const row: NoteImage = { ...image, createdBy: uid };
      item.noteImages = [...rows, row];
      item.updatedAt = Date.now();
      item.updatedBy = uid;
      return row;
    }, ['items']);
  } catch (error) {
    throw toAppError(error, 'Unable to save the picture');
  }
}

/** Drops one picture from a list item's note and returns it, so its file can go. */
export async function removeItemNoteImage(
  _householdId: string,
  listId: string,
  itemId: string,
  imageId: string,
): Promise<NoteImage | null> {
  try {
    let removed: NoteImage | null = null;
    await mutateLocalData((data) => {
      const item = data.items.find((entry) => entry.id === itemId && entry.listId === listId);
      if (!item) throw new AppError('item/missing', 'This product no longer exists.');
      const rows = item.noteImages ?? [];
      const row = rows.find((image) => image.id === imageId);
      if (!row) return;
      removed = row;
      item.noteImages = rows.filter((image) => image.id !== imageId);
      item.updatedAt = Date.now();
    }, ['items']);
    return removed;
  } catch (error) {
    throw toAppError(error, 'Unable to remove the picture');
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

/**
 * Saves a list's items as a reusable blueprint. The list itself is left alone;
 * the template is a separate row, so editing or deleting the list later does not
 * change what the next shopping run starts from.
 */
export async function saveListAsTemplate(
  listId: string,
  repeat: TemplateRepeat,
  uid: string,
): Promise<string> {
  const id = createId();
  try {
    await mutateLocalData((data) => {
      const list = data.shoppingLists.find((candidate) => candidate.id === listId);
      if (!list) throw new AppError('list/missing', 'This list no longer exists.');
      const now = Date.now();
      const today = localIsoDate(new Date());
      data.shoppingLists.unshift({
        id,
        householdId: LOCAL_HOUSEHOLD_ID,
        name: list.name,
        description: list.description,
        status: 'draft',
        createdBy: uid,
        createdAt: now,
        updatedAt: now,
        updatedBy: uid,
        itemCount: 0,
        purchasedCount: 0,
        estimatedTotalMinor: 0,
        actualTotalMinor: 0,
        isTemplate: true,
        templateItems: templateItemsFrom(data.items.filter((item) => item.listId === listId)),
        templateRepeat: repeat,
        templateNextDate: nextTemplateDate(repeat, today),
      });
      logActivity(data, 'list_created', 'listTemplate', id, { name: list.name, repeat });
    }, ['shoppingLists', 'activityLogs']);
    return id;
  } catch (error) {
    throw toAppError(error, 'Unable to save the template');
  }
}

/**
 * Makes a real list from a template. A repeating template moves its own next
 * date forward in the same transaction, so one due copy can never be made twice.
 */
export async function createListFromTemplate(
  templateId: string,
  uid: string,
  today: string = localIsoDate(new Date()),
): Promise<string> {
  const id = createId();
  try {
    await mutateLocalData((data) => {
      const template = data.shoppingLists.find(
        (candidate) => candidate.id === templateId && candidate.isTemplate === true,
      );
      if (!template) throw new AppError('template/missing', 'This template no longer exists.');
      const now = Date.now();
      const list: ShoppingList = {
        id,
        householdId: LOCAL_HOUSEHOLD_ID,
        name: template.name,
        description: template.description,
        shoppingDate: today,
        status: 'active',
        createdBy: uid,
        createdAt: now,
        updatedAt: now,
        updatedBy: uid,
        itemCount: 0,
        purchasedCount: 0,
        estimatedTotalMinor: 0,
        actualTotalMinor: 0,
      };
      data.shoppingLists.unshift(list);
      for (const entry of template.templateItems ?? []) {
        data.items.push({
          id: createId(),
          householdId: LOCAL_HOUSEHOLD_ID,
          listId: id,
          productNameSnapshot: entry.productName,
          quantity: entry.quantity,
          unit: entry.unit,
          customUnit: entry.customUnit,
          categoryId: entry.categoryId,
          status: 'pending',
          addedBy: uid,
          addedAt: now,
          updatedAt: now,
          updatedBy: uid,
        });
      }
      recalculateListTotals(data, list);
      if (template.templateRepeat === 'weekly' || template.templateRepeat === 'monthly') {
        template.templateNextDate = nextTemplateDate(template.templateRepeat, today);
        template.updatedAt = now;
      }
      logActivity(data, 'list_created', 'shoppingList', id, { name: template.name, templateId });
    }, ['shoppingLists', 'items', 'activityLogs']);
    return id;
  } catch (error) {
    throw toAppError(error, 'Unable to create the list');
  }
}

/** Changes how often a template repeats, keeping the date it already has. */
export async function setTemplateRepeat(templateId: string, repeat: TemplateRepeat): Promise<void> {
  try {
    await mutateLocalData((data) => {
      const template = data.shoppingLists.find(
        (candidate) => candidate.id === templateId && candidate.isTemplate === true,
      );
      if (!template) throw new AppError('template/missing', 'This template no longer exists.');
      template.templateRepeat = repeat;
      const next = nextTemplateDate(repeat, localIsoDate(new Date()));
      if (next) template.templateNextDate = next;
      else delete template.templateNextDate;
      template.updatedAt = Date.now();
      logActivity(data, 'list_updated', 'listTemplate', templateId, { repeat });
    }, ['shoppingLists', 'activityLogs']);
  } catch (error) {
    throw toAppError(error, 'Unable to change the template');
  }
}

export async function deleteTemplate(templateId: string): Promise<void> {
  try {
    await mutateLocalData((data) => {
      data.shoppingLists = data.shoppingLists.filter(
        (candidate) => !(candidate.id === templateId && candidate.isTemplate === true),
      );
      logActivity(data, 'list_updated', 'listTemplate', templateId, { deleted: true });
    }, ['shoppingLists', 'activityLogs']);
  } catch (error) {
    throw toAppError(error, 'Unable to delete the template');
  }
}
