import type { SavingsAsset } from '@/types';
import { goldValueMinor, savingsTotals, savingsValuation, sortSavings } from '../savings';
import type { GoldRates } from '../rates';
import type { IsaghaSnapshot } from '../isagha';

const base = {
  householdId: 'local-household',
  currency: 'EGP' as const,
  createdBy: 'local-user',
  createdAt: 1,
  updatedAt: 1,
};

function asset(
  overrides: Partial<SavingsAsset> & Pick<SavingsAsset, 'id' | 'kind' | 'name' | 'amountMinor'>,
): SavingsAsset {
  return { ...base, ...overrides };
}

describe('savings helpers', () => {
  it('values gold from weight and price per gram', () => {
    expect(goldValueMinor(2.5, 450_000)).toBe(1_125_000);
    expect(goldValueMinor(0, 450_000)).toBe(0);
    expect(goldValueMinor(2, -1)).toBe(0);
    expect(goldValueMinor(Number.NaN, 100)).toBe(0);
  });

  it('groups totals by kind and sums gold weight', () => {
    const totals = savingsTotals([
      asset({ id: '1', kind: 'cash', name: 'Home', amountMinor: 100_000 }),
      asset({ id: '2', kind: 'money', name: 'Bank', amountMinor: 500_000 }),
      asset({ id: '3', kind: 'gold', name: 'Ring', amountMinor: 900_000, grams: 2 }),
      asset({ id: '4', kind: 'gold', name: 'Bracelet', amountMinor: 450_000, grams: 1 }),
    ]);

    expect(totals.totalMinor).toBe(1_950_000);
    expect(totals.byKind).toEqual({ cash: 100_000, money: 500_000, gold: 1_350_000 });
    expect(totals.goldGrams).toBe(3);
    expect(totals.count).toBe(4);
  });

  it('ignores corrupted amounts instead of poisoning the total', () => {
    const totals = savingsTotals([
      asset({ id: '1', kind: 'cash', name: 'Home', amountMinor: Number.NaN }),
      asset({ id: '2', kind: 'money', name: 'Bank', amountMinor: 25_000 }),
    ]);

    expect(totals.totalMinor).toBe(25_000);
    expect(totals.byKind.cash).toBe(0);
  });

  it('groups totals by currency and keeps the preferred currency as headline', () => {
    const assets = [
      asset({ id: '1', kind: 'cash', name: 'Wallet', amountMinor: 50_000, currency: 'USD' }),
      asset({ id: '2', kind: 'cash', name: 'Home', amountMinor: 200_000, currency: 'EGP' }),
      asset({ id: '3', kind: 'money', name: 'Bank', amountMinor: 100_000, currency: 'SAR' }),
    ];

    const egp = savingsTotals(assets, 'EGP');
    expect(egp.primaryCurrency).toBe('EGP');
    expect(egp.totalMinor).toBe(200_000);
    expect(egp.currencies).toEqual([
      { currency: 'EGP', totalMinor: 200_000 },
      { currency: 'USD', totalMinor: 50_000 },
      { currency: 'SAR', totalMinor: 100_000 },
    ]);

    const usd = savingsTotals(assets, 'USD');
    expect(usd.primaryCurrency).toBe('USD');
    expect(usd.totalMinor).toBe(50_000);
    expect(usd.currencies[0]?.currency).toBe('USD');
    expect(usd.byKind.cash).toBe(50_000);
  });

  it('sorts recent records first with a deterministic tie-break', () => {
    const sorted = sortSavings([
      asset({ id: 'a', kind: 'cash', name: 'Beta', amountMinor: 1, updatedAt: 10 }),
      asset({ id: 'b', kind: 'cash', name: 'Alpha', amountMinor: 1, updatedAt: 10 }),
      asset({ id: 'c', kind: 'cash', name: 'Newest', amountMinor: 1, updatedAt: 20 }),
    ]);

    expect(sorted.map((row) => row.id)).toEqual(['c', 'b', 'a']);
  });

  it('values gold and foreign currency at live rates and reports the gain', () => {
    const rates: GoldRates = {
      gram24kUsdMinor: 10_000,
      usdRates: { USD: 1, EGP: 50, SAR: 3.75 },
      fetchedAt: 1,
    };
    const assets = [
      asset({ id: 'cash', kind: 'cash', name: 'Wallet', amountMinor: 100_000 }),
      asset({
        id: 'usd',
        kind: 'money',
        name: 'USD account',
        currency: 'USD',
        amountMinor: 10_000,
        originalBaseValueMinor: 400_000,
        originalBaseCurrency: 'EGP',
      }),
      asset({
        id: 'gold',
        kind: 'gold',
        name: 'Ring',
        amountMinor: 400_000,
        grams: 10,
        karat: 24,
      }),
    ];

    const valuation = savingsValuation(assets, 'EGP', rates);

    // $100 at 50 EGP and 10g × (100 USD/oz-g × 50) = 50,000 EGP.
    expect(valuation.byKind).toEqual({ cash: 100_000, money: 500_000, gold: 5_000_000 });
    expect(valuation.totalMinor).toBe(5_600_000);
    expect(valuation.originalTotalMinor).toBe(900_000);
    expect(valuation.gainMinor).toBe(4_700_000);
    expect(valuation.goldGrams).toBe(10);
    expect(valuation.needsRates).toBe(false);

    const gold = valuation.assets.find((entry) => entry.asset.id === 'gold');
    expect(gold?.currentValueMinor).toBe(5_000_000);
    expect(gold?.marketPriceMinor).toBe(500_000);
    expect(gold?.live).toBe(true);

    const usd = valuation.assets.find((entry) => entry.asset.id === 'usd');
    expect(usd?.currentBaseMinor).toBe(500_000);
    expect(usd?.originalBaseMinor).toBe(400_000);
    expect(usd?.gainMinor).toBe(100_000);
    expect(usd?.marketPriceKind).toBe('exchangeRate');
  });

  it('prices gold from the Egyptian market when a market snapshot exists', () => {
    const rates: GoldRates = {
      gram24kUsdMinor: 10_000,
      usdRates: { USD: 1, EGP: 50, SAR: 3.75 },
      fetchedAt: 1,
    };
    const market: IsaghaSnapshot = {
      source: 'iSagha',
      fetchedAt: 1,
      rows: [
        {
          unit: '21',
          name: 'عيار 21',
          type: 'gram',
          karat: 21,
          currency: 'EGP',
          sell: 5940,
          sellGap: 233,
          sellGapDirection: 'positive',
          buy: 5885,
          buyGap: 189,
          buyGapDirection: 'positive',
          change: -5,
          changePercent: -0.08,
        },
      ],
    };

    const valuation = savingsValuation(
      [
        asset({
          id: 'ring',
          kind: 'gold',
          name: 'Ring',
          amountMinor: 400_000,
          grams: 10,
          karat: 21,
        }),
      ],
      'EGP',
      rates,
      market,
    );

    const gold = valuation.assets[0];
    // 10 g × 5,885 EGP (dealer buy) instead of 10 g × 4,375 EGP from spot.
    expect(gold?.marketPriceMinor).toBe(588_500);
    expect(gold?.currentValueMinor).toBe(5_885_000);
    expect(gold?.live).toBe(true);
  });

  it('still values EGP gold from the market when FX is unavailable', () => {
    const market: IsaghaSnapshot = {
      source: 'iSagha',
      fetchedAt: 1,
      rows: [
        {
          unit: '24',
          name: 'عيار 24',
          type: 'gram',
          karat: 24,
          currency: 'EGP',
          sell: 6788.5,
          sellGap: 266.25,
          sellGapDirection: 'positive',
          buy: 6725.75,
          buyGap: 216,
          buyGapDirection: 'positive',
          change: -5,
          changePercent: -0.08,
        },
      ],
    };

    const valuation = savingsValuation(
      [asset({ id: 'bar', kind: 'gold', name: 'Bar', amountMinor: 100_000, grams: 2, karat: 24 })],
      'EGP',
      null,
      market,
    );

    expect(valuation.assets[0]?.currentValueMinor).toBe(1_345_150);
    expect(valuation.needsRates).toBe(false);
  });

  it('flags records that need rates instead of dropping them silently', () => {
    const valuation = savingsValuation(
      [asset({ id: 'usd', kind: 'money', name: 'USD', currency: 'USD', amountMinor: 10_000 })],
      'EGP',
      null,
    );

    expect(valuation.needsRates).toBe(true);
    expect(valuation.byKind.money).toBe(0);
    expect(valuation.totalMinor).toBe(0);
  });

  it('falls back to the stored cost basis when live rates are unavailable', () => {
    const valuation = savingsValuation(
      [
        asset({
          id: 'usd',
          kind: 'money',
          name: 'USD',
          currency: 'USD',
          amountMinor: 10_000,
          originalBaseValueMinor: 400_000,
          originalBaseCurrency: 'EGP',
        }),
      ],
      'EGP',
      null,
    );

    expect(valuation.needsRates).toBe(true);
    expect(valuation.byKind.money).toBe(400_000);
    expect(valuation.totalMinor).toBe(400_000);
    // Without a live rate the value is stale, so no misleading gain is shown.
    expect(valuation.gainMinor).toBe(0);
  });
});
