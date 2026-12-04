import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { importShoppingList } from '@/features/shopping-lists/repository';
import {
  buildListTransfer,
  parseListTransfer,
  resolveImportedList,
} from '@/features/shopping-lists/transfer';
import { readLocalData } from '@/services/local/db';
import { AppError } from '@/services/errors';
import type { Category, ShoppingList, ShoppingListItem } from '@/types';

function fileStamp(timestamp: number): string {
  const date = new Date(timestamp);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}

function safeFileName(name: string): string {
  const slug = name
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug.length > 0 ? slug : 'shopping-list';
}

/** Writes one portable list file and opens the native share sheet. */
export async function exportShoppingListFile(
  list: ShoppingList,
  items: readonly ShoppingListItem[],
  categories: readonly Category[],
): Promise<string> {
  const payload = buildListTransfer(list, items, categories);
  const now = Date.now();
  const file = new File(Paths.document, `${safeFileName(list.name)}-${fileStamp(now)}.json`);
  file.create({ overwrite: true, intermediates: true });
  await file.write(JSON.stringify(payload, null, 2));

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      dialogTitle: 'Export shopping list',
      mimeType: 'application/json',
      UTI: 'public.json',
    });
  }
  return file.uri;
}

/**
 * Opens the system file picker and imports the chosen list. Returns `null` when
 * the user cancels, otherwise the id of the newly created list.
 */
export async function importShoppingListFromFile(
  householdId: string,
  uid: string,
): Promise<string | null> {
  if (typeof File.pickFileAsync !== 'function') {
    throw new AppError('transfer/unavailable', 'Importing lists is available in the mobile app.');
  }

  const picked = await File.pickFileAsync({
    mimeTypes: ['application/json', 'text/plain'],
  });
  if (picked.canceled) return null;

  const payload = parseListTransfer(await picked.result.text());
  const data = await readLocalData();
  return importShoppingList(householdId, uid, resolveImportedList(payload, data.categories));
}
