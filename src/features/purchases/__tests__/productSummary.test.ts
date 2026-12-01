import type { Purchase } from '@/types';
import { summarizeProductPurchases } from '../productSummary';

function purchase(overrides: Partial<Purchase>): Purchase {
  return {
    id: 'purchase',
    householdId: 'local-household',
    operationId: 'operation',
    productNameSnapshot: 'Tomato',
    quantity: 1,
    unit: 'kg',
    totalPriceMinor: 1000,
    unitPriceMinor: 1000,
    purchasedAt: 1_000,
    purchasedBy: 'local-user',
    categoryId: 'vegetables',
    ...overrides,
  };
}

describe('product purchase summary', () => {
  it('uses the latest purchase unit price, not the last edited one', () => {
    const summary = summarizeProductPurchases([
      purchase({ id: 'a', purchasedAt: 1_000, unitPriceMinor: 1000 }),
      purchase({ id: 'b', purchasedAt: 2_000, unitPriceMinor: 2000 }),
    ]);
    expect(summary.lastKnownPriceMinor).toBe(2000);
    expect(summary.lastPurchasedAt).toBe(2_000);
    expect(summary.purchaseCount).toBe(2);
  });

  it('keeps the latest price when an older purchase is corrected', () => {
    const summary = summarizeProductPurchases([
      purchase({ id: 'old', purchasedAt: 1_000, unitPriceMinor: 5000 }),
      purchase({ id: 'new', purchasedAt: 2_000, unitPriceMinor: 2000 }),
    ]);
    expect(summary.lastKnownPriceMinor).toBe(2000);
  });

  it('reflects a correction on the latest purchase', () => {
    const summary = summarizeProductPurchases([
      purchase({ id: 'old', purchasedAt: 1_000, unitPriceMinor: 1000 }),
      purchase({
        id: 'new',
        purchasedAt: 2_000,
        unitPriceMinor: 2500,
        previousUnitPriceMinor: 2000,
        correctedAt: 3_000,
      }),
    ]);
    expect(summary.lastKnownPriceMinor).toBe(2500);
  });

  it('ignores unavailable records and reports an empty summary', () => {
    expect(summarizeProductPurchases([])).toEqual({
      lastKnownPriceMinor: undefined,
      lastPurchasedAt: undefined,
      purchaseCount: 0,
    });
    expect(
      summarizeProductPurchases([purchase({ quantity: 0, unitPriceMinor: undefined })]).purchaseCount,
    ).toBe(0);
  });
});
