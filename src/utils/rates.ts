import { CURRENCIES, type CurrencyCode } from '@/types';

/** Rates refresh window: a screen opening more often reuses the cached values. */
export const RATES_TTL_MS = 30 * 60 * 1000;

/** One troy ounce in grams, used to turn the gold spot price into a gram price. */
export const TROY_OUNCE_GRAMS = 31.1034768;

export interface GoldRates {
  /** Price of one gram of 24k gold in USD minor units (cents). */
  gram24kUsdMinor: number;
  /** Units of each supported currency per 1 USD. */
  usdRates: Record<CurrencyCode, number>;
  /** When the values were fetched, in epoch milliseconds. */
  fetchedAt: number;
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/**
 * Builds a sanitized snapshot from the two public APIs. The cached record uses
 * the same shape, so one validator covers both paths.
 */
export function goldRatesFromApi(
  goldPricePerOunceUsd: unknown,
  fxRates: unknown,
  fetchedAt = Date.now(),
): GoldRates | null {
  if (!isPositiveNumber(goldPricePerOunceUsd)) return null;

  const source = fxRates as Record<string, unknown> | null | undefined;
  const usdRates = {} as Record<CurrencyCode, number>;
  for (const code of CURRENCIES) {
    const value = code === 'USD' ? 1 : source?.[code];
    if (!isPositiveNumber(value)) return null;
    usdRates[code] = value;
  }

  const gram24kUsdMinor = Math.round((goldPricePerOunceUsd / TROY_OUNCE_GRAMS) * 100);
  if (!isPositiveNumber(gram24kUsdMinor)) return null;

  return { gram24kUsdMinor, usdRates, fetchedAt };
}

/** Rejects corrupted or outdated cache entries instead of showing bad prices. */
export function parseRatesCache(raw: string | null): GoldRates | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<GoldRates> | null;
    if (!value || typeof value !== 'object') return null;
    if (!isPositiveNumber(value.gram24kUsdMinor) || !isPositiveNumber(value.fetchedAt)) {
      return null;
    }

    const usdRates = {} as Record<CurrencyCode, number>;
    for (const code of CURRENCIES) {
      const rate = code === 'USD' ? 1 : value.usdRates?.[code];
      if (!isPositiveNumber(rate)) return null;
      usdRates[code] = rate;
    }

    return {
      gram24kUsdMinor: Math.round(value.gram24kUsdMinor),
      usdRates,
      fetchedAt: value.fetchedAt,
    };
  } catch {
    return null;
  }
}

export function isRatesStale(rates: GoldRates, now = Date.now()): boolean {
  return now - rates.fetchedAt >= RATES_TTL_MS;
}

/**
 * Price of one gram for the requested karat and currency. The public source
 * quotes 24k, so lower karats are scaled by `karat / 24`.
 */
export function goldGramPriceMinor(
  rates: GoldRates,
  currency: CurrencyCode,
  karat = 24,
): number {
  const fx = rates.usdRates[currency] ?? 1;
  const factor = Math.min(Math.max(karat, 1), 24) / 24;
  return Math.round(rates.gram24kUsdMinor * fx * factor);
}

/** Converts a minor-unit amount between currencies using the USD cross rates. */
export function convertMinor(
  amountMinor: number,
  from: CurrencyCode,
  to: CurrencyCode,
  rates: GoldRates,
): number {
  if (from === to) return amountMinor;
  const fromRate = rates.usdRates[from] ?? 1;
  const toRate = rates.usdRates[to] ?? 1;
  if (!isPositiveNumber(fromRate) || !isPositiveNumber(toRate)) return amountMinor;
  return Math.round((amountMinor * toRate) / fromRate);
}
