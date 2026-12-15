import { gcm } from '@noble/ciphers/aes.js';
import { bytesToHex, hexToBytes, randomBytes, utf8ToBytes, bytesToUtf8 } from '@noble/ciphers/utils.js';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';

/**
 * Password-protected backups.
 *
 * The plain JSON backup is the whole device: every purchase, saving, due and
 * zakat record. It leaves the phone through the system share sheet, so anyone
 * who receives the file can read it. This wraps the same payload in AES-256-GCM
 * with a key stretched from a password the user types, using audited pure-JS
 * crypto (`@noble`), which keeps working on Hermes without a native module.
 *
 * The file is self-describing: format, version, KDF, iteration count, salt and
 * nonce travel with the ciphertext, so a future change can raise the cost or
 * swap the cipher and still read today's files.
 *
 * Everything is hex-encoded because Hermes has no `btoa`/`Buffer`, and a backup
 * of a household's records is small enough that the extra size does not matter.
 */
export { MIN_BACKUP_PASSWORD_LENGTH, isAcceptablePassword } from './backupRules';

export const ENCRYPTED_BACKUP_FORMAT = 'family-expenses.backup.encrypted';
export const ENCRYPTED_BACKUP_VERSION = 1;
export const BACKUP_KDF_ITERATIONS = 210_000;

const SALT_BYTES = 16;
const NONCE_BYTES = 12;

export interface EncryptedBackupFile {
  format: typeof ENCRYPTED_BACKUP_FORMAT;
  version: number;
  cipher: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  nonce: string;
  /** Ciphertext with the GCM authentication tag appended. */
  ciphertext: string;
}

/** True when a parsed backup file is the encrypted shape. */
export function isEncryptedBackup(value: unknown): value is EncryptedBackupFile {
  if (typeof value !== 'object' || value === null) return false;
  const file = value as Partial<EncryptedBackupFile>;
  return (
    file.format === ENCRYPTED_BACKUP_FORMAT &&
    typeof file.salt === 'string' &&
    typeof file.nonce === 'string' &&
    typeof file.ciphertext === 'string'
  );
}

function normalizePassword(password: string): Uint8Array {
  // Unicode normalization so a password typed with a different keyboard form
  // still derives the same key.
  return utf8ToBytes(password.normalize('NFKC'));
}

async function deriveKey(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  return pbkdf2Async(sha256, normalizePassword(password), salt, {
    c: iterations,
    dkLen: 32,
  });
}

export async function encryptBackup(
  plaintext: string,
  password: string,
): Promise<EncryptedBackupFile> {
  const salt = randomBytes(SALT_BYTES);
  const nonce = randomBytes(NONCE_BYTES);
  const key = await deriveKey(password, salt, BACKUP_KDF_ITERATIONS);
  const ciphertext = gcm(key, nonce).encrypt(utf8ToBytes(plaintext));
  return {
    format: ENCRYPTED_BACKUP_FORMAT,
    version: ENCRYPTED_BACKUP_VERSION,
    cipher: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: BACKUP_KDF_ITERATIONS,
    salt: bytesToHex(salt),
    nonce: bytesToHex(nonce),
    ciphertext: bytesToHex(ciphertext),
  };
}

/**
 * Decrypts a backup. Throws when the password is wrong or the file was edited:
 * GCM authenticates the payload, so a damaged file never restores as garbage.
 */
export async function decryptBackup(file: EncryptedBackupFile, password: string): Promise<string> {
  if (file.version > ENCRYPTED_BACKUP_VERSION) {
    throw new Error('This backup was written by a newer version of the app.');
  }
  const key = await deriveKey(password, hexToBytes(file.salt), file.iterations);
  const plaintext = gcm(key, hexToBytes(file.nonce)).decrypt(hexToBytes(file.ciphertext));
  return bytesToUtf8(plaintext);
}
