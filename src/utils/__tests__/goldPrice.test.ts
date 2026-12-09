import type { GoldRates } from '@/utils/rates';
import type { IsaghaPrice, IsaghaSnapshot } from '@/utils/isagha';
import { goldGramPriceMinorFor, MARKET_PRICE_CURRENCY } from '@/utils/goldPrice';

const rates: GoldRates = {
  gram24kUsdMinor: 10_000,
  usdRates: { USD: 1, EGP: 50, SAR: 3.75 },
  fetchedAt: 1,
};

function gram(karat: number, buy: number, sell = buy + 50): IsaghaPrice {
  return {
    unit: String(karat),
    name: `عيار ${karat}`,
    type: 'gram',
    karat,
    currency: 'EGP',
    sell,
    sellGap: 100,
    sellGapDirection: 'positive',
    buy,
    buyGap: 80,
    buyGapDirection: 'positive',
    change: 0,
    changePercent: -0.08,
  };
}

function market(rows: IsaghaPrice[]): IsaghaSnapshot {
  return { source: 'iSagha', fetchedAt: 1, rows };
}

describe('goldGramPriceMinorFor', () => {
  it('uses the Egyptian market price, not the global spot price', () => {
    const snapshot = market([gram(21, 5885), gram(24, 6725.75)]);
    // Spot 24K would be 10,000 × 50 = 500,000 minor (5,000 EGP); the local
    // quote is 6,725.75 EGP, which is what a dealer here pays.
    expect(goldGramPriceMinorFor(rates, snapshot, 'EGP', 24)).toBe(672_575);
    expect(goldGramPriceMinorFor(rates, snapshot, 'EGP', 21)).toBe(588_500);
  });

  it('prices gold in EGP without any FX snapshot', () => {
    const snapshot = market([gram(21, 5885)]);
    expect(goldGramPriceMinorFor(null, snapshot, 'EGP', 21)).toBe(588_500);
  });

  it('converts the EGP quote for other currencies instead of using spot', () => {
    const snapshot = market([gram(24, 6725.75)]);
    // 6,725.75 EGP ÷ 50 EGP/USD = 134.515 USD.
    expect(goldGramPriceMinorFor(rates, snapshot, 'USD', 24)).toBe(13_452);
    // 134.515 USD × 3.75 SAR = 504.43 SAR.
    expect(goldGramPriceMinorFor(rates, snapshot, 'SAR', 24)).toBe(50_443);
  });

  it('scales a karat the market does not quote', () => {
    const snapshot = market([gram(21, 5885)]);
    expect(goldGramPriceMinorFor(null, snapshot, 'EGP', 12)).toBe(
      Math.round(((5885 * 12) / 21) * 100),
    );
  });

  it('falls back to the global spot price without a market snapshot', () => {
    expect(goldGramPriceMinorFor(rates, null, 'EGP', 24)).toBe(500_000);
    expect(goldGramPriceMinorFor(rates, null, 'EGP', 21)).toBe(437_500);
    expect(goldGramPriceMinorFor(rates, market([gram(21, 0)]), 'USD', 24)).toBe(10_000);
  });

  it('returns null when no source has a usable price', () => {
    expect(goldGramPriceMinorFor(null, null, 'EGP', 21)).toBeNull();
    expect(goldGramPriceMinorFor(null, market([gram(21, 0)]), 'USD', 21)).toBeNull();
    expect(goldGramPriceMinorFor(rates, null, 'EGP', 0)).toBeNull();
    expect(goldGramPriceMinorFor(rates, null, 'EGP', Number.NaN)).toBeNull();
    expect(MARKET_PRICE_CURRENCY).toBe('EGP');
  });
});
