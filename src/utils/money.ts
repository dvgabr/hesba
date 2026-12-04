import type { CurrencyCode } from '@/types';
import { CURRENCY_LOCALE, DEFAULT_CURRENCY } from '@/constants/config';

/** Parse a decimal money string into integer minor units without float drift. */
export function toMinor(value: string | number): number {
  const text = typeof value === 'number' ? value.toFixed(2) : value.trim();
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) throw new Error(`Invalid money value: ${value}`);
  const sign = match[1] === '-' ? -1 : 1;
  const major = Number(match[2]);
  const minorPart = (match[3] ?? '').padEnd(2, '0');
  if (!Number.isSafeInteger(major)) throw new Error(`Money value too large: ${value}`);
  return sign * (major * 100 + Number(minorPart));
}

export function fromMinor(minor: number): number {
  return minor / 100;
}

export function sumMinor(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/** Placeholder shown instead of financial values when privacy mode is on. */
export const MASKED_AMOUNT = '••••••';

/** Computes price per unit, rounded to the nearest minor unit. */
export function unitPriceMinor(totalPriceMinor: number, quantity: number): number | undefined {
  if (!Number.isFinite(quantity) || quantity <= 0) return undefined;
  return Math.round(totalPriceMinor / quantity);
}

/** Total charged for a line: unit price × purchased quantity, in minor units. */
export function lineTotalMinor(unitPriceMinorValue: number, quantity: number): number {
  if (!Number.isFinite(quantity) || quantity <= 0) return 0;
  return Math.round(unitPriceMinorValue * quantity);
}

/**
 * Intl formatters are surprisingly expensive to construct and the UI formats
 * dozens of amounts per screen. One formatter per currency is enough.
 */
const moneyFormatters = new Map<CurrencyCode, Intl.NumberFormat>();

function formatterFor(currency: CurrencyCode): Intl.NumberFormat {
  const cached = moneyFormatters.get(currency);
  if (cached) return cached;
  const formatter = new Intl.NumberFormat(CURRENCY_LOCALE[currency], {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  moneyFormatters.set(currency, formatter);
  return formatter;
}

export function formatMoney(amountMinor: number, currency: CurrencyCode = DEFAULT_CURRENCY): string {
  return formatterFor(currency).format(fromMinor(amountMinor));
}

const compactFormatters = new Map<CurrencyCode, Intl.NumberFormat>();

function compactFormatterFor(currency: CurrencyCode): Intl.NumberFormat {
  const cached = compactFormatters.get(currency);
  if (cached) return cached;
  const formatter = new Intl.NumberFormat(CURRENCY_LOCALE[currency], {
    style: 'currency',
    currency,
    notation: 'compact',
    maximumFractionDigits: 1,
  });
  compactFormatters.set(currency, formatter);
  return formatter;
}

/** Compact currency for narrow stat tiles: avoids wrapping long amounts. */
export function formatMoneyCompact(
  amountMinor: number,
  currency: CurrencyCode = DEFAULT_CURRENCY,
): string {
  const major = fromMinor(amountMinor);
  if (Math.abs(major) < 10_000) return formatterFor(currency).format(major);
  return compactFormatterFor(currency).format(major);
}

/** Percentage change from previous to current; undefined when no baseline exists. */
export function percentChange(current: number, previous: number): number | undefined {
  if (previous === 0) return undefined;
  return ((current - previous) / Math.abs(previous)) * 100;
}

/** Guard against NaNs entering Firestore from corrupted local data. */
export function safeMinor(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
}
