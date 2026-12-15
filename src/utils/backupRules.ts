/**
 * The rules a backup password has to meet, kept apart from the crypto module so
 * a screen can state them without pulling the cipher into its bundle.
 */
export const MIN_BACKUP_PASSWORD_LENGTH = 8;

export function isAcceptablePassword(password: string): boolean {
  return password.length >= MIN_BACKUP_PASSWORD_LENGTH;
}
