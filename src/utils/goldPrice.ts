import type { CurrencyCode } from '@/types';
import { isaghaGramPrice, type IsaghaSnapshot } from './isagha';
import { convertMinor, goldGramPriceMinor, type GoldRates } from './rates';

/** iSagha publishes every price in Egyptian pounds. */
export const MARKET_PRICE_CURRENCY: CurrencyCode = 'EGP';

/**
 * Price of one gram of `karat`, in `currency` minor units.
 *
 * The Egyptian market price wins whenever it is available: a local dealer
 * quote already includes the import premium and the local spread, so it is the
 * price a holding in Egypt can actually be sold at. The global spot price is
 * only a fallback for when the market snapshot is missing (live rates off,
 * first launch offline, or an unusable page). A price quoted in EGP is
 * converted with the same FX snapshot, so a USD or SAR holding is still valued
 * from the Egyptian market rather than from spot.
 *
 * Returns `null` when neither source can produce a positive price.
 */
export function goldGramPriceMinorFor(
  rates: GoldRates | null | undefined,
  market: IsaghaSnapshot | null | undefined,
  currency: CurrencyCode,
  karat: number,
): number | null {
  if (!Number.isFinite(karat) || karat <= 0) return null;

  const marketEgp = isaghaGramPrice(market, karat);
  if (marketEgp !== null && marketEgp > 0) {
    if (currency === MARKET_PRICE_CURRENCY) return Math.round(marketEgp * 100);
    // Without the FX snapshot an EGP quote cannot be expressed in another
    // currency; falling through to spot would also fail for the same reason.
    if (rates) {
      return convertMinor(
        Math.round(marketEgp * 100),
        MARKET_PRICE_CURRENCY,
        currency,
        rates,
      );
    }
    return null;
  }

  if (!rates) return null;
  const spot = goldGramPriceMinor(rates, currency, karat);
  return spot > 0 ? spot : null;
}
