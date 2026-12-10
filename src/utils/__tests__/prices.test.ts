import {
  aggregateByCategory,
  aggregateByMonth,
  calculatePriceStatistics,
  normalizePricePoint,
  priceChartPoints,
  topCategoryTotals,
  topProducts,
} from '@/utils/prices';

const points = [
  { purchasedAt: 1, totalPriceMinor: 800, quantity: 2, unit: 'kg' as const },
  { purchasedAt: 2, totalPriceMinor: 1000, quantity: 2, unit: 'kg' as const },
  { purchasedAt: 3, totalPriceMinor: 900, quantity: 2, unit: 'kg' as const },
];

describe('price utilities', () => {
  it('normalizes grams to kilograms for comparison', () => {
    const point = normalizePricePoint({
      purchasedAt: 1,
      totalPriceMinor: 500,
      quantity: 1000,
      unit: 'g',
    });
    expect(point.comparable).toBe(true);
    expect(point.canonicalUnit).toBe('kg');
    expect(point.canonicalUnitPriceMinor).toBe(500);
  });

  it('calculates price statistics without overwriting history', () => {
    const stats = calculatePriceStatistics(points);
    expect(stats.count).toBe(3);
    expect(stats.latestMinor).toBe(450);
    expect(stats.lowestMinor).toBe(400);
    expect(stats.highestMinor).toBe(500);
    expect(stats.averageMinor).toBe(450);
    expect(stats.totalSpentMinor).toBe(2700);
  });

  it('aggregates by category and month', () => {
    expect(
      aggregateByCategory([
        { categoryId: 'a', totalPriceMinor: 100 },
        { categoryId: 'a', totalPriceMinor: 200 },
        { categoryId: 'b', totalPriceMinor: 50 },
      ]),
    ).toEqual({ a: 300, b: 50 });

    const months = aggregateByMonth([
      { purchasedAt: Date.UTC(2026, 0, 5), totalPriceMinor: 100 },
      { purchasedAt: Date.UTC(2026, 0, 20), totalPriceMinor: 200 },
      { purchasedAt: Date.UTC(2026, 1, 1), totalPriceMinor: 50 },
    ]);
    expect(months).toHaveLength(2);
    expect(months[0]).toMatchObject({ key: '2026-01', totalMinor: 300, purchaseCount: 2 });
  });

  it('ranks top products by spend', () => {
    const ranked = topProducts([
      { productId: 'rice', productNameSnapshot: 'Rice', totalPriceMinor: 100 },
      { productId: 'rice', productNameSnapshot: 'Rice', totalPriceMinor: 150 },
      { productId: 'milk', productNameSnapshot: 'Milk', totalPriceMinor: 80 },
    ]);
    expect(ranked[0]).toMatchObject({ key: 'rice', totalMinor: 250 });
  });

  it('maps price values into chart coordinates', () => {
    expect(priceChartPoints([])).toEqual([]);
    expect(priceChartPoints([10])).toHaveLength(1);
    const coordinates = priceChartPoints([10, 20, 30], 100, 50, 10);
    expect(coordinates[0]).toMatchObject({ x: 10, y: 40 });
    expect(coordinates[2]).toMatchObject({ x: 90, y: 10 });
  });
});

describe('price statistics across units', () => {
  it('reports the unit the product is bought in and lists every unit recorded', () => {
    const stats = calculatePriceStatistics([
      { purchasedAt: 1, totalPriceMinor: 2000, quantity: 1, unit: 'kg' },
      { purchasedAt: 2, totalPriceMinor: 1000, quantity: 1, unit: 'kg' },
      { purchasedAt: 3, totalPriceMinor: 500, quantity: 1, unit: 'piece' },
    ]);
    expect(stats.unit).toBe('kg');
    expect(stats.units).toEqual([
      { unit: 'kg', count: 2 },
      { unit: 'piece', count: 1 },
    ]);
    // The headline numbers describe the dominant unit only.
    expect(stats.averageMinor).toBe(1500);
    expect(stats.points).toHaveLength(2);
    // The totals still cover every purchase.
    expect(stats.count).toBe(3);
    expect(stats.totalSpentMinor).toBe(3500);
  });

  it('compares grams and kilos on the same base', () => {
    const stats = calculatePriceStatistics([
      { purchasedAt: 1, totalPriceMinor: 2000, quantity: 1, unit: 'kg' },
      { purchasedAt: 2, totalPriceMinor: 1200, quantity: 500, unit: 'g' },
    ]);
    expect(stats.unit).toBe('kg');
    expect(stats.units).toEqual([{ unit: 'kg', count: 2 }]);
    // 500 g for 12.00 EGP is 24.00 EGP per kilo.
    expect(stats.latestMinor).toBe(2400);
    expect(stats.highestMinor).toBe(2400);
    expect(stats.lowestMinor).toBe(2000);
  });

  it('leaves the statistics empty when nothing was bought', () => {
    const stats = calculatePriceStatistics([]);
    expect(stats.unit).toBeUndefined();
    expect(stats.units).toEqual([]);
    expect(stats.averageMinor).toBeUndefined();
  });
});

describe('top category totals', () => {
  it('merges categories and returns the biggest first', () => {
    const rows = [
      { categoryId: 'veg', totalPriceMinor: 3_000 },
      { categoryId: 'meat', totalPriceMinor: 9_000 },
      { categoryId: 'veg', totalPriceMinor: 1_000 },
      { categoryId: 'bakery', totalPriceMinor: 500 },
    ];

    expect(topCategoryTotals(rows, 2)).toEqual([
      { categoryId: 'meat', totalMinor: 9_000 },
      { categoryId: 'veg', totalMinor: 4_000 },
    ]);
  });

  it('drops categories with no spend and handles an empty month', () => {
    expect(topCategoryTotals([], 3)).toEqual([]);
    expect(
      topCategoryTotals([
        { categoryId: 'zero', totalPriceMinor: 0 },
        { categoryId: 'used', totalPriceMinor: 100 },
      ]),
    ).toEqual([{ categoryId: 'used', totalMinor: 100 }]);
  });
});
