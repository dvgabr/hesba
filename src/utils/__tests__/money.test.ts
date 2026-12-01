import { formatMoney, fromMinor, lineTotalMinor, percentChange, sumMinor, toMinor, unitPriceMinor } from '@/utils/money';

describe('money utilities', () => {
  it('parses decimal strings into integer minor units', () => {
    expect(toMinor('12.30')).toBe(1230);
    expect(toMinor('0.05')).toBe(5);
    expect(toMinor(85)).toBe(8500);
    expect(toMinor('-3.4')).toBe(-340);
  });

  it('rejects invalid money values', () => {
    expect(() => toMinor('12.345')).toThrow();
    expect(() => toMinor('abc')).toThrow();
  });

  it('sums and formats minor units safely', () => {
    expect(sumMinor([100, 250, 25])).toBe(375);
    expect(fromMinor(375)).toBe(3.75);
    expect(formatMoney(123456, 'EGP')).toContain('1,234.56');
  });

  it('computes unit price and percentage change', () => {
    expect(unitPriceMinor(900, 2)).toBe(450);
    expect(unitPriceMinor(100, 0)).toBeUndefined();
    expect(percentChange(110, 100)).toBe(10);
    expect(percentChange(100, 0)).toBeUndefined();
  });

  it('derives a line total from a unit price and quantity', () => {
    expect(lineTotalMinor(2000, 2.5)).toBe(5000);
    expect(lineTotalMinor(625, 2)).toBe(1250);
    expect(lineTotalMinor(2000, 0)).toBe(0);
  });
});
