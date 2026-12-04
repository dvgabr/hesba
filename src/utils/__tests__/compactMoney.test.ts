import { formatMoneyCompact } from '@/utils/money';

describe('formatMoneyCompact', () => {
  it('keeps exact amounts for everyday values', () => {
    expect(formatMoneyCompact(123_456, 'EGP')).toContain('1,234.56');
  });

  it('abbreviates large amounts so narrow tiles do not wrap', () => {
    const compact = formatMoneyCompact(5_000_000, 'EGP');
    expect(compact).not.toContain('50,000.00');
    expect(compact.length).toBeLessThan(12);
  });

  it('is stable across repeated calls (formatters are cached)', () => {
    expect(formatMoneyCompact(2_000_000, 'USD')).toBe(formatMoneyCompact(2_000_000, 'USD'));
  });
});
