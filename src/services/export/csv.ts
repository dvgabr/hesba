import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { readLocalData } from '@/services/local/db';
import type { AppSettings } from '@/types';
import { buildAllDataCsv } from '@/utils/csv';

function fileName(timestamp: number): string {
  const date = new Date(timestamp);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `family-expenses-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}.csv`;
}

/** Writes to the app's document directory and opens the native share sheet. */
export async function exportAllDataCsv(
  displayName: string,
  preferences?: AppSettings,
): Promise<string> {
  const data = await readLocalData();
  const now = Date.now();
  const csv = buildAllDataCsv(data, displayName, now, preferences);
  const file = new File(Paths.document, fileName(now));
  if (file.exists) file.delete();
  file.create();
  await file.write(csv);

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      dialogTitle: 'Export Family Expenses data',
      mimeType: 'text/csv',
    });
  }
  return file.uri;
}
