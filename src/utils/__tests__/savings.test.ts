import type { SavingsAsset } from '@/types';
import { goldValueMinor, savingsTotals, sortSavings } from '../savings';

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
});
