import type { Purchase } from '@/types';

export interface ProductPurchaseSummary {
  lastKnownPriceMinor?: number;
  lastPurchasedAt?: number;
  purchaseCount: number;
}

/**
 * Derives the catalog price fields from purchase history. The latest purchase
 * wins, so correcting an older purchase never rewrites the current price.
 */
export function summarizeProductPurchases(
  purchases: readonly Purchase[],
): ProductPurchaseSummary {
  let lastKnownPriceMinor: number | undefined;
  let lastPurchasedAt: number | undefined;
  let purchaseCount = 0;

  for (const purchase of purchases) {
    if (purchase.quantity <= 0) continue;
    purchaseCount += 1;
    if (lastPurchasedAt === undefined || purchase.purchasedAt >= lastPurchasedAt) {
      lastPurchasedAt = purchase.purchasedAt;
      lastKnownPriceMinor = purchase.unitPriceMinor;
    }
  }

  return { lastKnownPriceMinor, lastPurchasedAt, purchaseCount };
}
