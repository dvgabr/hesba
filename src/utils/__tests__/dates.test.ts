import {
  formatDate,
  formatMonthShort,
  formatMonthYear,
  formatTime,
  gregorianMonthGrid,
  isValidIsoDate,
  localIsoDate,
  isoDateToTimestamp,
  monthKey,
  monthKeysBack,
  monthRange,
  previousMonth,
  setDateFormatLanguage,
  weekdayIndex,
} from '../dates';

describe('date utilities', () => {
  it('builds half-open local month ranges', () => {
    expect(monthRange(2026, 12)).toEqual({
      key: '2026-12',
      start: new Date(2026, 11, 1).getTime(),
      end: new Date(2027, 0, 1).getTime(),
    });
    expect(() => monthRange(2026, 13)).toThrow();
  });

  it('handles year rollover', () => {
    expect(previousMonth(2026, 1)).toEqual({ year: 2025, month: 12 });
    expect(monthKey(new Date(2026, 0, 15))).toBe('2026-01');
  });

  it('returns the last N month keys in ascending order', () => {
    expect(monthKeysBack(3, new Date(2026, 11, 15))).toEqual(['2026-10', '2026-11', '2026-12']);
  });
});

describe('strict ISO dates', () => {
  it('rejects a day that would silently roll over', () => {
    expect(isValidIsoDate('2026-02-31')).toBe(false);
    expect(isValidIsoDate('2026-13-01')).toBe(false);
    expect(isValidIsoDate('2026-02-29')).toBe(false);
    expect(isValidIsoDate('2028-02-29')).toBe(true);
    expect(isValidIsoDate('08/12/2026')).toBe(false);
    expect(isValidIsoDate(undefined)).toBe(false);
  });

  it('maps a valid date to local noon and drops an unreal one', () => {
    expect(isoDateToTimestamp('2026-12-08')).toBe(new Date(2026, 11, 8, 12).getTime());
    expect(isoDateToTimestamp('2026-02-31')).toBeUndefined();
    expect(isoDateToTimestamp(null)).toBeUndefined();
  });
});

describe('date formatting', () => {
  it('renders a placeholder instead of throwing on a bad timestamp', () => {
    expect(formatDate(undefined)).toBe('—');
    expect(formatDate(Number.NaN)).toBe('—');
    expect(formatTime(Number.POSITIVE_INFINITY)).toBe('—');
  });

  it('follows the UI language', () => {
    const timestamp = new Date(2026, 11, 8, 9, 30).getTime();
    const english = formatDate(timestamp, 'en');
    expect(english).toMatch(/Dec/);

    setDateFormatLanguage('ar');
    const arabic = formatDate(timestamp);
    setDateFormatLanguage('en');
    expect(arabic).not.toBe(english);
    expect(formatDate(timestamp)).toBe(english);
  });
});

describe('calendar grid', () => {
  it('lays out a month as six Sunday-first weeks', () => {
    const grid = gregorianMonthGrid(2026, 12);
    const first = grid[0];
    if (!first) throw new Error('the grid is empty');

    expect(grid).toHaveLength(42);
    expect(first.iso).toBe('2026-11-29');
    expect(weekdayIndex(first.iso)).toBe(0);
    expect(weekdayIndex('2026-12-01')).toBe(2);
    expect(grid.filter((cell) => !cell.outside).map((cell) => cell.day)).toEqual(
      Array.from({ length: 31 }, (_, index) => index + 1),
    );
  });

  it('rejects an impossible month instead of shifting it', () => {
    expect(() => gregorianMonthGrid(2026, 13)).toThrow();
    expect(() => weekdayIndex('2026-02-31')).toThrow();
  });

  it('formats a month heading in the active language', () => {
    expect(formatMonthYear(2026, 12, 'en')).toBe('December 2026');
    expect(formatMonthYear(2026, 12, 'ar')).toContain('٢٠٢٦');
  });

  it('formats a short month label for compact charts', () => {
    expect(formatMonthShort(2026, 12, 'en')).toBe('Dec');
    expect(formatMonthShort(2026, 7, 'en')).toBe('Jul');
    expect(formatMonthShort(2026, 12, 'ar').length).toBeGreaterThan(0);
  });

  it('builds today as a local calendar day', () => {
    expect(localIsoDate(new Date(2026, 11, 8, 23, 30))).toBe('2026-12-08');
  });
});
