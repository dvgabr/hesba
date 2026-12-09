import { DEFAULT_CURRENCY } from '@/constants/config';
import { CURRENCIES, type CurrencyCode, type SavingsAsset, type SavingsKind } from '@/types';
import { convertMinor, type GoldRates } from './rates';
import { goldGramPriceMinorFor } from './goldPrice';
import type { IsaghaSnapshot } from './isagha';
import { compareText } from '@/utils/search';

/** Value of a gold record: weight × price per gram of the recorded karat. */
export function goldValueMinor(grams: number, pricePerGramMinor: number): number {
  if (
    !Number.isFinite(grams) ||
    !Number.isFinite(pricePerGramMinor) ||
    grams <= 0 ||
    pricePerGramMinor <= 0
  ) {
    return 0;
  }
  return Math.round(grams * pricePerGramMinor);
}

export interface CurrencyTotal {
  currency: CurrencyCode;
  totalMinor: number;
}

export interface SavingsAssetValuation {
  asset: SavingsAsset;
  currency: CurrencyCode;
  /** Current value in the asset's own currency. */
  currentValueMinor: number;
  /** Value recorded when the holding was saved, in the asset's own currency. */
  originalValueMinor: number;
  /** Current value converted into the selected base currency. */
  currentBaseMinor: number;
  /** Cost basis converted into the selected base currency. */
  originalBaseMinor: number;
  gainMinor: number;
  gainPercent?: number;
  /** Current gold gram price or currency exchange rate, in `marketPriceCurrency`. */
  marketPriceMinor?: number;
  marketPriceKind?: 'goldGram' | 'exchangeRate';
  marketPriceCurrency?: CurrencyCode;
  /** True when the live rates were used for this asset. */
  live: boolean;
}

export interface SavingsValuation {
  assets: SavingsAssetValuation[];
  /** Combined current value in the selected base currency. */
  totalMinor: number;
  originalTotalMinor: number;
  gainMinor: number;
  gainPercent?: number;
  primaryCurrency: CurrencyCode;
  /** Current value of every kind, converted into the base currency. */
  byKind: Record<SavingsKind, number>;
  /** Holdings per original currency, useful as a secondary breakdown. */
  currencies: CurrencyTotal[];
  goldGrams: number;
  count: number;
  /** At least one record needs a live rate that is not available yet. */
  needsRates: boolean;
}

function toBaseMinor(
  amountMinor: number,
  from: CurrencyCode,
  to: CurrencyCode,
  rates: GoldRates | null | undefined,
): number | undefined {
  if (from === to) return amountMinor;
  if (!rates) return undefined;
  return convertMinor(amountMinor, from, to, rates);
}

function percentFrom(original: number, current: number): number | undefined {
  if (!Number.isFinite(original) || original <= 0) return undefined;
  return ((current - original) / original) * 100;
}

/**
 * Values savings at today's gold price and exchange rates.
 *
 * The recorded `amountMinor` remains the cost basis. Gold is re-priced from
 * grams and the latest gram price — the Egyptian market price when it is
 * available, the global spot price otherwise — and foreign currency is
 * converted into the selected base currency. `originalBaseValueMinor`
 * (captured when the record was saved) makes FX gains visible instead of
 * comparing an amount with itself.
 */
export function savingsValuation(
  assets: readonly SavingsAsset[],
  baseCurrency: CurrencyCode = DEFAULT_CURRENCY,
  rates: GoldRates | null = null,
  market: IsaghaSnapshot | null = null,
): SavingsValuation {
  const byKind: Record<SavingsKind, number> = { cash: 0, money: 0, gold: 0 };
  const byCurrency = new Map<CurrencyCode, number>();
  let totalMinor = 0;
  let originalTotalMinor = 0;
  let goldGrams = 0;
  let needsRates = false;

  const valued = assets.map((asset): SavingsAssetValuation => {
    const currency = asset.currency ?? baseCurrency;
    const originalValueMinor = Number.isFinite(asset.amountMinor) ? asset.amountMinor : 0;
    const karat = asset.karat && asset.karat >= 1 && asset.karat <= 24 ? asset.karat : 24;
    const grams = asset.kind === 'gold' ? asset.grams ?? 0 : 0;

    let currentValueMinor = originalValueMinor;
    let marketPriceMinor: number | undefined;
    let marketPriceKind: SavingsAssetValuation['marketPriceKind'];
    let marketPriceCurrency = currency;
    let live = false;

    if (asset.kind === 'gold' && grams > 0) {
      const gramPrice = goldGramPriceMinorFor(rates, market, currency, karat);
      if (gramPrice !== null) {
        currentValueMinor = goldValueMinor(grams, gramPrice);
        marketPriceMinor = gramPrice;
        marketPriceKind = 'goldGram';
        live = true;
      }
      if (marketPriceMinor === undefined && asset.pricePerGramMinor) {
        marketPriceMinor = asset.pricePerGramMinor;
        marketPriceKind = 'goldGram';
      }
    } else if (asset.kind === 'money' && currency !== baseCurrency) {
      if (rates) {
        // One unit of the holding currency, expressed in the base currency.
        marketPriceMinor = convertMinor(100, currency, baseCurrency, rates);
        marketPriceKind = 'exchangeRate';
        marketPriceCurrency = baseCurrency;
        live = true;
      }
    }

    // Older records have no stored cost basis. For gold (and any other holding)
    // `amountMinor` is the value recorded at save time, so converting it gives a
    // meaningful comparison instead of pretending the gain is always zero.
    const originalBaseMinor =
      (asset.originalBaseValueMinor !== undefined && asset.originalBaseCurrency
        ? toBaseMinor(
            asset.originalBaseValueMinor,
            asset.originalBaseCurrency,
            baseCurrency,
            rates,
          )
        : undefined) ??
      toBaseMinor(originalValueMinor, currency, baseCurrency, rates) ??
      (currency === baseCurrency ? originalValueMinor : 0);
    // When live rates are unavailable, keep the last known base value rather
    // than dropping the holding out of the headline as a false zero.
    const currentBaseMinor =
      toBaseMinor(currentValueMinor, currency, baseCurrency, rates) ?? originalBaseMinor;
    const gainMinor = currentBaseMinor - originalBaseMinor;
    const gainPercent = percentFrom(originalBaseMinor, currentBaseMinor);

    if (!rates && currency !== baseCurrency) needsRates = true;

    byKind[asset.kind] += currentBaseMinor;
    byCurrency.set(currency, (byCurrency.get(currency) ?? 0) + currentValueMinor);
    totalMinor += currentBaseMinor;
    originalTotalMinor += originalBaseMinor;
    if (asset.kind === 'gold' && Number.isFinite(grams)) goldGrams += grams;

    return {
      asset,
      currency,
      currentValueMinor,
      originalValueMinor,
      currentBaseMinor,
      originalBaseMinor,
      gainMinor,
      gainPercent,
      marketPriceMinor,
      marketPriceKind,
      marketPriceCurrency,
      live,
    };
  });

  const currencies: CurrencyTotal[] = CURRENCIES.map((currency) => ({
    currency,
    totalMinor: byCurrency.get(currency) ?? 0,
  })).filter((entry) => entry.totalMinor > 0);

  return {
    assets: valued,
    totalMinor,
    originalTotalMinor,
    gainMinor: totalMinor - originalTotalMinor,
    gainPercent: percentFrom(originalTotalMinor, totalMinor),
    primaryCurrency: baseCurrency,
    byKind,
    currencies,
    goldGrams,
    count: assets.length,
    needsRates,
  };
}

export interface SavingsTotals {
  /** Total in `primaryCurrency`, used for the headline amount. */
  totalMinor: number;
  primaryCurrency: CurrencyCode;
  /** Every currency with a positive balance, primary first. */
  currencies: CurrencyTotal[];
  /** Value per kind in `primaryCurrency`; other currencies are in `currencies`. */
  byKind: Record<SavingsKind, number>;
  /** Weight of every gold record, independent of its currency. */
  goldGrams: number;
  count: number;
}

/**
 * Savings can be recorded in different currencies, so totals are grouped
 * instead of adding unrelated amounts together. `primaryCurrency` is the
 * preferred (app) currency when it has records, otherwise the first one used.
 */
export function savingsTotals(
  assets: readonly SavingsAsset[],
  preferredCurrency: CurrencyCode = DEFAULT_CURRENCY,
): SavingsTotals {
  const byCurrency = new Map<CurrencyCode, number>();
  const byKindCurrency = new Map<CurrencyCode, Record<SavingsKind, number>>();
  let goldGrams = 0;

  for (const asset of assets) {
    const currency = asset.currency ?? DEFAULT_CURRENCY;
    const value = Number.isFinite(asset.amountMinor) ? asset.amountMinor : 0;
    byCurrency.set(currency, (byCurrency.get(currency) ?? 0) + value);

    const kindTotals = byKindCurrency.get(currency) ?? { cash: 0, money: 0, gold: 0 };
    kindTotals[asset.kind] = (kindTotals[asset.kind] ?? 0) + value;
    byKindCurrency.set(currency, kindTotals);

    if (asset.kind === 'gold' && Number.isFinite(asset.grams)) {
      goldGrams += asset.grams ?? 0;
    }
  }

  const active = CURRENCIES.filter((currency) => (byCurrency.get(currency) ?? 0) > 0);
  const primaryCurrency = active.includes(preferredCurrency)
    ? preferredCurrency
    : (active[0] ?? preferredCurrency);
  const currencies: CurrencyTotal[] = [
    ...(active.includes(primaryCurrency) ? [primaryCurrency] : []),
    ...active.filter((currency) => currency !== primaryCurrency),
  ].map((currency) => ({ currency, totalMinor: byCurrency.get(currency) ?? 0 }));

  return {
    totalMinor: byCurrency.get(primaryCurrency) ?? 0,
    primaryCurrency,
    currencies,
    byKind: byKindCurrency.get(primaryCurrency) ?? { cash: 0, money: 0, gold: 0 },
    goldGrams,
    count: assets.length,
  };
}

/** Newest records first; the name breaks ties so the order is deterministic. */
export function sortSavings(assets: readonly SavingsAsset[]): SavingsAsset[] {
  return [...assets].sort((a, b) => {
    if (b.updatedAt !== a.updatedAt) return b.updatedAt - a.updatedAt;
    return compareText(a.name, b.name);
  });
}

const gramFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

/** Latin digits, matching the money and date formatting used across the app. */
export function formatGrams(grams: number): string {
  return gramFormatter.format(grams);
}
