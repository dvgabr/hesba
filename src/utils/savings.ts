import { DEFAULT_CURRENCY } from '@/constants/config';
import { CURRENCIES, type CurrencyCode, type SavingsAsset, type SavingsKind } from '@/types';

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
    return a.name.localeCompare(b.name);
  });
}

const gramFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

/** Latin digits, matching the money and date formatting used across the app. */
export function formatGrams(grams: number): string {
  return gramFormatter.format(grams);
}
