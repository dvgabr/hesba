import { monthKey, monthKeysBack, monthRange, previousMonth } from '../dates';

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
