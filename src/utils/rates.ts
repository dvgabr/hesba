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
  /**
   * Optional user-set 24k gram prices, in minor units of the keyed currency.
   * They take priority over the fetched quote without changing the cached one.
   */
  gramPriceOverrides?: Partial<Record<CurrencyCode, number>>;
}

/** One override set by the user, stored per display currency. */
export interface CurrencyRateOverride {
  /** Units of the currency per 1 USD. */
  usdRate?: number;
  /** Price of one gram of 24k gold in the currency's minor units. */
  goldGramPriceMinor?: number;
}

export type ManualRates = Partial<Record<CurrencyCode, CurrencyRateOverride>>;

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

    const overrides: Partial<Record<CurrencyCode, number>> = {};
    if (value.gramPriceOverrides && typeof value.gramPriceOverrides === 'object') {
      for (const code of CURRENCIES) {
        const price = value.gramPriceOverrides[code];
        if (isPositiveNumber(price)) overrides[code] = Math.round(price);
      }
    }

    return {
      gram24kUsdMinor: Math.round(value.gram24kUsdMinor),
      usdRates,
      fetchedAt: value.fetchedAt,
      gramPriceOverrides: overrides,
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
  const factor = Math.min(Math.max(karat, 1), 24) / 24;
  const override = rates.gramPriceOverrides?.[currency];
  if (isPositiveNumber(override)) return Math.round(override * factor);
  const fx = rates.usdRates[currency] ?? 1;
  return Math.round(rates.gram24kUsdMinor * fx * factor);
}

/**
 * Applies user-entered rates on top of the fetched snapshot. The source data
 * stays untouched, so clearing an override instantly restores the live value.
 *
 * When there is no fetched snapshot yet, a manual gold price or USD rate is
 * enough to build a synthetic snapshot so valuations still work offline.
 */
export function applyManualRates(rates: GoldRates | null, manual: ManualRates): GoldRates | null {
  const base: GoldRates = rates ?? {
    gram24kUsdMinor: 0,
    usdRates: Object.fromEntries(CURRENCIES.map((code) => [code, code === 'USD' ? 1 : 0])) as Record<
      CurrencyCode,
      number
    >,
    fetchedAt: 0,
  };

  const usdRates = { ...base.usdRates };
  const gramPriceOverrides = { ...base.gramPriceOverrides };
  let changed = false;

  for (const code of CURRENCIES) {
    const entry = manual[code];
    if (entry?.usdRate && isPositiveNumber(entry.usdRate)) {
      usdRates[code] = entry.usdRate;
      changed = true;
    }
    if (entry?.goldGramPriceMinor && isPositiveNumber(entry.goldGramPriceMinor)) {
      gramPriceOverrides[code] = Math.round(entry.goldGramPriceMinor);
      changed = true;
    }
  }

  if (!changed) return rates;
  return { ...base, usdRates, gramPriceOverrides };
}

/** Sanitizes persisted overrides before they reach the valuation. */
export function parseManualRates(value: unknown): ManualRates {
  if (!value || typeof value !== 'object') return {};
  const result: ManualRates = {};
  const source = value as Record<string, unknown>;
  for (const code of CURRENCIES) {
    const entry = source[code] as Partial<CurrencyRateOverride> | null | undefined;
    if (!entry || typeof entry !== 'object') continue;
    const clean: CurrencyRateOverride = {};
    if (isPositiveNumber(entry.usdRate)) clean.usdRate = entry.usdRate;
    if (isPositiveNumber(entry.goldGramPriceMinor)) {
      clean.goldGramPriceMinor = Math.round(entry.goldGramPriceMinor);
    }
    if (clean.usdRate !== undefined || clean.goldGramPriceMinor !== undefined) {
      result[code] = clean;
    }
  }
  return result;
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
