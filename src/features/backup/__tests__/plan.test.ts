import {
  backupsToDelete,
  backupFileName,
  backupStamp,
  isBackupDue,
  DEFAULT_BACKUP_SCHEDULE,
} from '@/features/backup/plan';

const NOON = new Date(2026, 11, 15, 12, 30).getTime();
const DAY = 86_400_000;

describe('backup schedule', () => {
  it('stays quiet while it is off', () => {
    expect(isBackupDue({ ...DEFAULT_BACKUP_SCHEDULE, frequency: 'off' }, NOON)).toBe(false);
    expect(
      isBackupDue({ frequency: 'off', keepCount: 5, lastBackupAt: NOON - 40 * DAY }, NOON),
    ).toBe(false);
  });

  it('runs the first time when it is on and nothing was uploaded yet', () => {
    expect(isBackupDue({ frequency: 'daily', keepCount: 5 }, NOON)).toBe(true);
    expect(isBackupDue({ frequency: 'weekly', keepCount: 5 }, NOON)).toBe(true);
  });

  it('waits a day for daily and a week for weekly', () => {
    expect(
      isBackupDue({ frequency: 'daily', keepCount: 5, lastBackupAt: NOON - 23 * 3_600_000 }, NOON),
    ).toBe(false);
    expect(
      isBackupDue({ frequency: 'daily', keepCount: 5, lastBackupAt: NOON - DAY }, NOON),
    ).toBe(true);
    expect(
      isBackupDue({ frequency: 'weekly', keepCount: 5, lastBackupAt: NOON - 6 * DAY }, NOON),
    ).toBe(false);
    expect(
      isBackupDue({ frequency: 'weekly', keepCount: 5, lastBackupAt: NOON - 7 * DAY }, NOON),
    ).toBe(true);
  });

  it('names a backup with a sortable local stamp', () => {
    expect(backupStamp(new Date(2026, 0, 5, 9, 7).getTime())).toBe('2026-01-05-0907');
    expect(backupFileName(new Date(2026, 0, 5, 9, 7).getTime())).toBe('hesba-2026-01-05-0907.heb');
  });

  it('keeps the newest copies and names the rest for deletion', () => {
    const names = [
      'hesba-2026-12-15-1200.hesba',
      'hesba-2026-12-14-1200.hesba',
      'hesba-2026-12-13-1200.hesba',
      'hesba-2026-12-12-1200.hesba',
    ];
    expect(backupsToDelete(names, 2)).toEqual([
      'hesba-2026-12-13-1200.hesba',
      'hesba-2026-12-12-1200.hesba',
    ]);
    expect(backupsToDelete(names, 10)).toEqual([]);
    // A bad count is clamped instead of deleting everything or nothing.
    expect(backupsToDelete(names, 0)).toHaveLength(3);
  });
});
