import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { AppError } from '@/services/errors';
import { readLocalData } from '@/services/local/db';
import { buildBackup, parseBackup, type BackupFile, type BackupMeta } from '@/utils/backup';
import { isAcceptablePassword } from '@/utils/backupRules';

function stamp(): string {
  const date = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(
    date.getHours(),
  )}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function backupFileName(now: number): string {
  const date = new Date(now);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `family-expenses-backup-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(
    date.getDate(),
  )}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}.json`;
}

async function writeAndShare(contents: string, name: string, title: string): Promise<string> {
  const file = new File(Paths.document, name);
  if (file.exists) file.delete();
  file.create();
  await file.write(contents);

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      dialogTitle: title,
      mimeType: 'application/json',
      UTI: 'public.json',
    });
  }
  return file.uri;
}

/**
 * Writes the complete device database (plus profile and preferences) to one
 * JSON file and opens the native share sheet.
 */
export async function exportFullBackup(meta: BackupMeta): Promise<string> {
  const data = await readLocalData();
  const now = Date.now();
  const payload = buildBackup(data, meta, now);
  return writeAndShare(
    JSON.stringify(payload),
    backupFileName(now),
    'Export Family Expenses backup',
  );
}

/**
 * The same backup, encrypted with a password the owner chooses.
 *
 * This is the export to use when the file leaves the phone: the plain JSON
 * holds every purchase, saving and due in readable form.
 */
export async function exportEncryptedBackup(meta: BackupMeta, password: string): Promise<string> {
  if (!isAcceptablePassword(password)) {
    throw new AppError(
      'backup/weak-password',
      'Use a password of at least 8 characters. It cannot be recovered.',
    );
  }
  const data = await readLocalData();
  const now = Date.now();
  const payload = buildBackup(data, meta, now);
  // The cipher is loaded only when a file is actually sealed or opened, so the
  // screens that show this button never carry it in their bundle.
  const { encryptBackup } = await import('@/utils/backupCrypto');
  const sealed = await encryptBackup(JSON.stringify(payload), password);
  return writeAndShare(
    JSON.stringify(sealed),
    `family-expenses-backup-${stamp()}.enc.json`,
    'Export encrypted Family Expenses backup',
  );
}

async function readPickedFile(): Promise<string | null> {
  if (Platform.OS === 'web' || typeof File.pickFileAsync !== 'function') {
    throw new AppError(
      'transfer/unavailable',
      'Restoring a backup is available in the mobile app.',
    );
  }
  const picked = await File.pickFileAsync({ mimeTypes: ['application/json', 'text/plain'] });
  if (picked.canceled) return null;
  return picked.result.text();
}

/** True when the chosen file is encrypted, so the UI can ask for its password. */
export async function pickedBackupIsEncrypted(): Promise<boolean> {
  const raw = await readPickedFile();
  if (raw === null) return false;
  try {
    const { isEncryptedBackup } = await import('@/utils/backupCrypto');
    return isEncryptedBackup(JSON.parse(raw));
  } catch {
    return false;
  }
}

/**
 * Opens the system file picker and validates the chosen backup. Returns `null`
 * when the user cancels; throws an `AppError` the UI can show for bad files.
 *
 * An encrypted file needs its password: pass `password`, or the caller gets
 * `backup/locked` first and asks for it.
 */
export async function pickBackupFile(password?: string): Promise<BackupFile | null> {
  const raw = await readPickedFile();
  if (raw === null) return null;

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new AppError('backup/invalid', 'That file is not a Hesba backup.');
  }

  const crypto = await import('@/utils/backupCrypto');
  if (crypto.isEncryptedBackup(value)) {
    if (!password) {
      throw new AppError('backup/locked', 'This backup is encrypted. Enter its password.');
    }
    let plaintext: string;
    try {
      plaintext = await crypto.decryptBackup(value, password);
    } catch {
      throw new AppError('backup/wrong-password', 'That password does not open this backup.');
    }
    return parseBackup(plaintext);
  }

  return parseBackup(raw);
}
