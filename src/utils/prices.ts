import type { QuantityUnit } from '@/types';
import { fromMinor, percentChange, unitPriceMinor } from './money';
import { compareText } from '@/utils/search';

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

export interface PriceUnitSummary {
  unit: string;
  count: number;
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
  /** The unit the statistics and `points` describe, when there is any data. */
  unit?: string;
  /** Every unit this product was bought in, most used first. */
  units: PriceUnitSummary[];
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

/**
 * Pure aggregation used by product detail and expense dashboards.
 *
 * Prices are grouped by the unit they are per. Averaging a kilo with a piece
 * produced a number that described nothing, so the headline statistics describe
 * the unit the product is most often bought in, and every other unit is
 * reported separately in `units`.
 */
export function calculatePriceStatistics(points: readonly PricePoint[]): PriceStatistics {
  const normalized = [...points]
    .sort((a, b) => a.purchasedAt - b.purchasedAt)
    .map(normalizePricePoint);

  const groups = new Map<string, NormalizedPricePoint[]>();
  for (const point of normalized) {
    const bucket = groups.get(point.canonicalUnit);
    if (bucket) bucket.push(point);
    else groups.set(point.canonicalUnit, [point]);
  }

  const units = [...groups.entries()]
    .map(([unit, group]) => ({ unit, count: group.length }))
    .sort((a, b) => b.count - a.count || compareText(a.unit, b.unit));

  const series = units[0] ? (groups.get(units[0].unit) ?? []) : [];
  const prices = series
    .map((point) => point.canonicalUnitPriceMinor ?? point.unitPriceMinor)
    .filter((value): value is number => value !== undefined);
  const latest = series.at(-1);
  const previous = series.at(-2);
  const latestPrice = latest?.canonicalUnitPriceMinor ?? latest?.unitPriceMinor;
  const previousPrice = previous?.canonicalUnitPriceMinor ?? previous?.unitPriceMinor;

  return {
    count: normalized.length,
    unit: units[0]?.unit,
    units,
    latestMinor: latestPrice,
    lowestMinor: prices.length ? Math.min(...prices) : undefined,
    highestMinor: prices.length ? Math.max(...prices) : undefined,
    averageMinor: prices.length
      ? Math.round(prices.reduce((sum, price) => sum + price, 0) / prices.length)
      : undefined,
    totalSpentMinor: normalized.reduce((sum, point) => sum + point.totalPriceMinor, 0),
    lastPurchasedAt: normalized.at(-1)?.purchasedAt,
    changePercent:
      latestPrice !== undefined && previousPrice !== undefined
        ? percentChange(latestPrice, previousPrice)
        : undefined,
    points: series,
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

export interface CategoryTotal {
  categoryId: string;
  totalMinor: number;
}

/**
 * Categories that carry spending, biggest first. A home widget shows a handful
 * of rows, so zero-spend categories are dropped instead of padded in.
 */
export function topCategoryTotals<T extends { categoryId: string; totalPriceMinor: number }>(
  records: readonly T[],
  limit = 3,
): CategoryTotal[] {
  const totals = new Map<string, number>();
  for (const record of records) {
    totals.set(record.categoryId, (totals.get(record.categoryId) ?? 0) + record.totalPriceMinor);
  }
  return [...totals.entries()]
    .filter(([, totalMinor]) => totalMinor > 0)
    .map(([categoryId, totalMinor]) => ({ categoryId, totalMinor }))
    .sort((a, b) => b.totalMinor - a.totalMinor)
    .slice(0, limit);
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
    .sort(([a], [b]) => compareText(a, b))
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
