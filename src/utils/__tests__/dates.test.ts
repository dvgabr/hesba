import {
  formatDate,
  formatTime,
  isValidIsoDate,
  isoDateToTimestamp,
  monthKey,
  monthKeysBack,
  monthRange,
  previousMonth,
  setDateFormatLanguage,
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
