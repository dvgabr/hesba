/**
 * When the automatic backup runs and which copies stay.
 *
 * Pure: the device clock is passed in, so the schedule is testable without a
 * phone and a background run can never drift because of a stale timer.
 */

export const BACKUP_FREQUENCIES = ['off', 'daily', 'weekly'] as const;
export type BackupFrequency = (typeof BACKUP_FREQUENCIES)[number];

export interface BackupSchedule {
  frequency: BackupFrequency;
  /** How many backups stay in the Drive folder; older ones are deleted. */
  keepCount: number;
  /** Epoch milliseconds of the last successful upload, if any. */
  lastBackupAt?: number;
}

export const DEFAULT_BACKUP_SCHEDULE: BackupSchedule = {
  frequency: 'off',
  keepCount: 5,
};

export const MIN_KEEP_COUNT = 1;
export const MAX_KEEP_COUNT = 30;

const DAY_MS = 86_400_000;
const INTERVAL_DAYS: Record<BackupFrequency, number> = { off: 0, daily: 1, weekly: 7 };

/** True when a backup is due now: on for a frequency and the interval has passed. */
export function isBackupDue(schedule: BackupSchedule, now: number): boolean {
  if (schedule.frequency === 'off') return false;
  if (schedule.lastBackupAt === undefined) return true;
  const days = INTERVAL_DAYS[schedule.frequency];
  return now - schedule.lastBackupAt >= days * DAY_MS;
}

/** Local `YYYY-MM-DD-HHmm`, so names sort by time and read like a file. */
export function backupStamp(now: number): string {
  const date = new Date(now);
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(
    date.getHours(),
  )}${pad(date.getMinutes())}`;
}

/** Encrypted backup files end in `.heb`; the Android backup rules copy only these. */
export const BACKUP_EXTENSION = '.heb';

export function backupFileName(now: number): string {
  return `hesba-${backupStamp(now)}${BACKUP_EXTENSION}`;
}

/**
 * Names to delete so only the newest `keepCount` remain. Sorting is on the
 * name, which carries the timestamp, so no API ordering is trusted.
 */
export function backupsToDelete(names: readonly string[], keepCount: number): string[] {
  const keep = Math.min(MAX_KEEP_COUNT, Math.max(MIN_KEEP_COUNT, Math.round(keepCount)));
  const sorted = [...names].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
  return sorted.slice(keep);
}
