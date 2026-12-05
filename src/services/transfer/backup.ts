import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { AppError } from '@/services/errors';
import { readLocalData } from '@/services/local/db';
import { buildBackup, parseBackup, type BackupFile, type BackupMeta } from '@/utils/backup';

function fileName(timestamp: number): string {
  const date = new Date(timestamp);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `family-expenses-backup-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(
    date.getDate(),
  )}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}.json`;
}

/**
 * Writes the complete device database (plus profile and preferences) to one
 * JSON file and opens the native share sheet.
 */
export async function exportFullBackup(meta: BackupMeta): Promise<string> {
  const data = await readLocalData();
  const now = Date.now();
  const payload = buildBackup(data, meta, now);
  const file = new File(Paths.document, fileName(now));
  if (file.exists) file.delete();
  file.create();
  await file.write(JSON.stringify(payload, null, 2));

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      dialogTitle: 'Export Family Expenses backup',
      mimeType: 'application/json',
      UTI: 'public.json',
    });
  }
  return file.uri;
}

/**
 * Opens the system file picker and validates the chosen backup. Returns `null`
 * when the user cancels; throws an `AppError` the UI can show for bad files.
 */
export async function pickBackupFile(): Promise<BackupFile | null> {
  if (Platform.OS === 'web' || typeof File.pickFileAsync !== 'function') {
    throw new AppError(
      'transfer/unavailable',
      'Restoring a backup is available in the mobile app.',
    );
  }

  const picked = await File.pickFileAsync({
    mimeTypes: ['application/json', 'text/plain'],
  });
  if (picked.canceled) return null;

  return parseBackup(await picked.result.text());
}
