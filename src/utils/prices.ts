import type { QuantityUnit } from '@/types';
import { fromMinor, percentChange, unitPriceMinor } from './money';

export interface PricePoint {
  purchasedAt: number;
  totalPriceMinor: number;
  quantity: number;
  unit: QuantityUnit;
  storeName?: string;
}

export interface NormalizedPricePoint extends PricePoint {
  unitPriceMinor?: number;
  canonicalUnitPriceMinor?: number;
  canonicalUnit: string;
  comparable: boolean;
}

export interface PriceStatistics {
  count: number;
  latestMinor?: number;
  lowestMinor?: number;
  highestMinor?: number;
  averageMinor?: number;
  totalSpentMinor: number;
  lastPurchasedAt?: number;
  changePercent?: number;
  points: NormalizedPricePoint[];
}

type Canonical = { factor: number; unit: string } | undefined;

/** Converts metric weights/volumes to a common base so comparisons are meaningful. */
function canonical(unit: QuantityUnit): Canonical {
  switch (unit) {
    case 'kg':
      return { factor: 1, unit: 'kg' };
    case 'g':
      return { factor: 1000, unit: 'kg' };
    case 'L':
      return { factor: 1, unit: 'L' };
    case 'ml':
      return { factor: 1000, unit: 'L' };
    default:
      return undefined;
  }
}

export function normalizePricePoint(point: PricePoint): NormalizedPricePoint {
  const unitPrice = unitPriceMinor(point.totalPriceMinor, point.quantity);
  const base = canonical(point.unit);
  if (!base) {
    return {
      ...point,
      unitPriceMinor: unitPrice,
      canonicalUnit: point.unit,
      comparable: false,
    };
  }
  const canonicalQuantity = point.quantity / base.factor;
  return {
    ...point,
    unitPriceMinor: unitPrice,
    canonicalUnitPriceMinor: unitPriceMinor(point.totalPriceMinor, canonicalQuantity),
    canonicalUnit: base.unit,
    comparable: true,
  };
}

/** Pure aggregation used by product detail and expense dashboards. */
export function calculatePriceStatistics(points: readonly PricePoint[]): PriceStatistics {
  const normalized = [...points]
    .sort((a, b) => a.purchasedAt - b.purchasedAt)
    .map(normalizePricePoint);

  const prices = normalized
    .map((point) => point.unitPriceMinor)
    .filter((value): value is number => value !== undefined);
  const latest = normalized.at(-1);
  const previous = normalized.at(-2);

  return {
    count: normalized.length,
    latestMinor: latest?.unitPriceMinor,
    lowestMinor: prices.length ? Math.min(...prices) : undefined,
    highestMinor: prices.length ? Math.max(...prices) : undefined,
    averageMinor: prices.length
      ? Math.round(prices.reduce((sum, price) => sum + price, 0) / prices.length)
      : undefined,
    totalSpentMinor: normalized.reduce((sum, point) => sum + point.totalPriceMinor, 0),
    lastPurchasedAt: latest?.purchasedAt,
    changePercent:
      latest?.unitPriceMinor !== undefined && previous?.unitPriceMinor !== undefined
        ? percentChange(latest.unitPriceMinor, previous.unitPriceMinor)
        : undefined,
    points: normalized,
  };
}

/** Aggregates arbitrary purchase-like records into category totals (minor units). */
export function aggregateByCategory<T extends { categoryId: string; totalPriceMinor: number }>(
  records: readonly T[],
): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const record of records) {
    totals[record.categoryId] = (totals[record.categoryId] ?? 0) + record.totalPriceMinor;
  }
  return totals;
}

export interface MonthlyTotal {
  key: string;
  totalMinor: number;
  purchaseCount: number;
  averageMinor?: number;
}

/** Groups purchases by YYYY-MM using local calendar month boundaries. */
export function aggregateByMonth<T extends { purchasedAt: number; totalPriceMinor: number }>(
  records: readonly T[],
): MonthlyTotal[] {
  const buckets = new Map<string, { totalMinor: number; purchaseCount: number }>();
  for (const record of records) {
    const date = new Date(record.purchasedAt);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const bucket = buckets.get(key) ?? { totalMinor: 0, purchaseCount: 0 };
    bucket.totalMinor += record.totalPriceMinor;
    bucket.purchaseCount += 1;
    buckets.set(key, bucket);
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, bucket]) => ({
      key,
      totalMinor: bucket.totalMinor,
      purchaseCount: bucket.purchaseCount,
      averageMinor: bucket.purchaseCount
        ? Math.round(bucket.totalMinor / bucket.purchaseCount)
        : undefined,
    }));
}

/** Top N products by spend, merging multiple purchases of the same product. */
export function topProducts<T extends { productId?: string; productNameSnapshot: string; totalPriceMinor: number }>(
  records: readonly T[],
  limit = 10,
): { key: string; name: string; totalMinor: number }[] {
  const totals = new Map<string, { name: string; totalMinor: number }>();
  for (const record of records) {
    const key = record.productId ?? `name:${record.productNameSnapshot}`;
    const entry = totals.get(key) ?? { name: record.productNameSnapshot, totalMinor: 0 };
    entry.totalMinor += record.totalPriceMinor;
    totals.set(key, entry);
  }
  return [...totals.entries()]
    .map(([key, value]) => ({ key, name: value.name, totalMinor: value.totalMinor }))
    .sort((a, b) => b.totalMinor - a.totalMinor)
    .slice(0, limit);
}

export interface PriceChartPoint {
  x: number;
  y: number;
  value: number;
}

/** Maps values into an SVG viewBox, keeping a flat series vertically centered. */
export function priceChartPoints(
  values: readonly number[],
  width = 300,
  height = 120,
  padding = 16,
): PriceChartPoint[] {
  if (values.length === 0) return [];
  if (values.length === 1) {
    return [{ x: width / 2, y: height / 2, value: values[0]! }];
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const usableWidth = width - padding * 2;
  const usableHeight = height - padding * 2;
  return values.map((value, index) => ({
    x: padding + (index * usableWidth) / (values.length - 1),
    y: padding + usableHeight * (1 - (value - min) / span),
    value,
  }));
}

export function formatPriceMinor(value: number | undefined): string {
  return value === undefined ? '—' : `${fromMinor(value).toFixed(2)}`;
}
