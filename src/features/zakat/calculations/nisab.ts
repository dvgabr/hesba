import type { ZakatNisabStandard, ZakatPolicy } from '@/types';
import type { ZakatMetalPrices } from './assets';

export interface NisabResult {
  standard: ZakatNisabStandard;
  /** Grams of pure metal in the threshold. */
  grams: number;
  /** Price of one gram of that metal in base-currency minor units. */
  pricePerGramMinor: number;
  valueMinor: number;
  /** False when the price has not been set; a calculation must not proceed. */
  available: boolean;
}

/**
 * Nisab value from the selected standard.
 *
 * Gold: 85 g of pure gold by default, priced with 24k gold.
 * Silver: 595 g of pure silver by default, priced with fine silver.
 *
 * Both gram thresholds are configurable because the classical tola-based
 * figures are quoted differently (85 g vs 87.48 g for gold, 595 g vs 612.36 g
 * for silver). Prices are never hardcoded.
 */
export function calculateNisab(policy: ZakatPolicy, prices: ZakatMetalPrices): NisabResult {
  const standard = policy.nisabStandard;
  const grams = standard === 'gold' ? policy.nisabGoldGrams : policy.nisabSilverGrams;
  const price =
    standard === 'gold' ? prices.goldPricePerGramMinor : prices.silverPricePerGramMinor;
  const available = Number.isFinite(price) && price > 0 && Number.isFinite(grams) && grams > 0;
  return {
    standard,
    grams,
    pricePerGramMinor: available ? price : 0,
    valueMinor: available ? Math.round(grams * price) : 0,
    available,
  };
}
