import { z } from 'zod';

import { AppError } from '@/services/errors';
import type { Category, ListStatus, QuantityUnit, ShoppingList, ShoppingListItem } from '@/types';
import { LIST_STATUSES, QUANTITY_UNITS } from '@/types';
import { normalizeText } from '@/utils/search';

/**
 * Portable list format. It intentionally carries only the *plan* (names,
 * quantities, units, categories and notes): purchase prices and history stay on
 * the device that recorded them, so importing a file can never duplicate an
 * expense or rewrite financial history.
 */
export const LIST_TRANSFER_FORMAT = 'family-expenses.shopping-list';
export const LIST_TRANSFER_VERSION = 1;

const transferItemSchema = z.object({
  productName: z.string().trim().min(1).max(200),
  quantity: z.number().positive().max(100_000),
  unit: z.enum(QUANTITY_UNITS),
  customUnit: z.string().trim().max(40).optional(),
  categoryId: z.string().trim().min(1).max(100),
  categoryName: z.string().trim().max(120).optional(),
  categoryNameAr: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(400).optional(),
});

const listTransferSchema = z.object({
  format: z.literal(LIST_TRANSFER_FORMAT),
  version: z.literal(LIST_TRANSFER_VERSION),
  exportedAt: z.number(),
  list: z.object({
    name: z.string().trim().min(1).max(100),
    description: z.string().trim().max(500).optional(),
    shoppingDate: z.string().trim().max(40).optional(),
    status: z.enum(LIST_STATUSES),
  }),
  items: z.array(transferItemSchema).max(500),
});

export type ListTransferItem = z.infer<typeof transferItemSchema>;
export type ListTransferFile = z.infer<typeof listTransferSchema>;

export interface ImportedListItemInput {
  productName: string;
  quantity: number;
  unit: QuantityUnit;
  customUnit?: string;
  categoryId: string;
  notes?: string;
}

export interface ImportedListInput {
  name: string;
  description?: string;
  shoppingDate?: string;
  /** Imported lists always start editable: completed/archived export as draft. */
  status: Extract<ListStatus, 'draft' | 'active'>;
  items: ImportedListItemInput[];
}

/** Builds the JSON payload written to disk when the user exports one list. */
export function buildListTransfer(
  list: ShoppingList,
  items: readonly ShoppingListItem[],
  categories: readonly Category[],
): ListTransferFile {
  const categoryById = new Map(categories.map((category) => [category.id, category]));

  return {
    format: LIST_TRANSFER_FORMAT,
    version: LIST_TRANSFER_VERSION,
    exportedAt: Date.now(),
    list: {
      name: list.name,
      description: list.description,
      shoppingDate: list.shoppingDate,
      status: list.status,
    },
    items: items.map((item) => {
      const category = categoryById.get(item.categoryId);
      return {
        productName: item.productNameSnapshot,
        quantity: item.quantity,
        unit: item.unit,
        customUnit: item.customUnit,
        categoryId: item.categoryId,
        categoryName: category?.name,
        categoryNameAr: category?.nameAr,
        notes: item.notes,
      };
    }),
  };
}

/** Rejects unrelated JSON files with a message the UI can show directly. */
export function parseListTransfer(text: string): ListTransferFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new AppError('transfer/invalid', 'This file is not a shopping list export.');
  }

  const parsed = listTransferSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError('transfer/invalid', 'This file is not a shopping list export.');
  }
  return parsed.data;
}

/**
 * Maps the portable payload onto the current device: categories are matched by
 * name (English or Arabic) and unknown ones fall back to "Other". Names are
 * free text, so products are matched later by their normalized name.
 */
export function resolveImportedList(
  payload: ListTransferFile,
  categories: readonly Category[],
): ImportedListInput {
  const categoryByName = new Map<string, string>();
  for (const category of categories) {
    categoryByName.set(normalizeText(category.name), category.id);
    if (category.nameAr) categoryByName.set(normalizeText(category.nameAr), category.id);
  }

  const knownIds = new Set(categories.map((category) => category.id));
  const fallbackId = knownIds.has('other') ? 'other' : categories[0]?.id ?? 'other';

  const resolveCategory = (item: ListTransferItem): string => {
    for (const name of [item.categoryName, item.categoryNameAr]) {
      if (!name) continue;
      const match = categoryByName.get(normalizeText(name));
      if (match) return match;
    }
    return knownIds.has(item.categoryId) ? item.categoryId : fallbackId;
  };

  return {
    name: payload.list.name,
    description: payload.list.description,
    shoppingDate: payload.list.shoppingDate,
    status: payload.list.status === 'active' ? 'active' : 'draft',
    items: payload.items.map((item) => ({
      productName: item.productName,
      quantity: item.quantity,
      unit: item.unit,
      customUnit: item.customUnit,
      categoryId: resolveCategory(item),
      notes: item.notes,
    })),
  };
}
