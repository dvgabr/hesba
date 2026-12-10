import type {
  ZakatAsset,
  ZakatInclusionReason,
  ZakatLiability,
  ZakatLiabilityBreakdownLine,
  ZakatPolicy,
  ZakatWarning,
} from '@/types';

export interface ZakatMetalPrices {
  goldPricePerGramMinor: number;
  silverPricePerGramMinor: number;
}

export interface AssetValuation {
  valueMinor: number;
  /** Derived from weight and the current metal price, or the recorded value. */
  source: 'derived' | 'recorded' | 'invalid';
  warning?: ZakatWarning;
}

export interface AssetInclusion {
  included: boolean;
  reason: ZakatInclusionReason;
}

/** Pure gold content of a gold item, in grams. */
export function pureGoldGrams(asset: Pick<ZakatAsset, 'grams' | 'karat'>): number {
  const grams = asset.grams ?? 0;
  const karat = asset.karat ?? 24;
  if (!Number.isFinite(grams) || grams <= 0) return 0;
  if (!Number.isFinite(karat) || karat <= 0) return 0;
  return grams * (Math.min(karat, 24) / 24);
}

/** Pure silver content as a fraction; defaults to fine silver when not given. */
export function silverPurity(asset: Pick<ZakatAsset, 'purity'>): number {
  const purity = asset.purity ?? 0.999;
  if (!Number.isFinite(purity) || purity <= 0) return 0;
  return Math.min(purity, 1);
}

/**
 * Value of an asset in base-currency minor units.
 *
 * Precious metals are valued from their weight and the current per-gram price,
 * so a price update revalues every holding consistently. If no price is set,
 * the recorded value is used and a warning is attached rather than silently
 * dropping the asset.
 */
export function valueAsset(asset: ZakatAsset, prices: ZakatMetalPrices): AssetValuation {
  const recorded = Number.isFinite(asset.valueMinor) ? Math.max(0, Math.round(asset.valueMinor)) : 0;

  if (asset.type === 'gold') {
    const pure = pureGoldGrams(asset);
    const price = prices.goldPricePerGramMinor;
    if (pure > 0 && Number.isFinite(price) && price > 0) {
      return { valueMinor: Math.round(pure * price), source: 'derived' };
    }
    if (recorded > 0) {
      return {
        valueMinor: recorded,
        source: 'recorded',
        warning: { code: 'using_recorded_asset_value', entityId: asset.id },
      };
    }
    return {
      valueMinor: 0,
      source: 'invalid',
      warning: { code: 'using_recorded_asset_value', entityId: asset.id },
    };
  }

  if (asset.type === 'silver') {
    const fine = (asset.grams ?? 0) * silverPurity(asset);
    const price = prices.silverPricePerGramMinor;
    if (fine > 0 && Number.isFinite(price) && price > 0) {
      return { valueMinor: Math.round(fine * price), source: 'derived' };
    }
    if (recorded > 0) {
      return {
        valueMinor: recorded,
        source: 'recorded',
        warning: { code: 'using_recorded_asset_value', entityId: asset.id },
      };
    }
    return {
      valueMinor: 0,
      source: 'invalid',
      warning: { code: 'using_recorded_asset_value', entityId: asset.id },
    };
  }

  if (!Number.isFinite(asset.valueMinor) || asset.valueMinor < 0) {
    return { valueMinor: 0, source: 'invalid' };
  }
  return { valueMinor: recorded, source: 'recorded' };
}

/**
 * Whether an asset enters the zakatable base. Personal-use property never
 * does, even if a record was mislabelled as zakatable. Disputed categories are
 * decided by the selected policy.
 */
export function inclusionOf(asset: ZakatAsset, policy: ZakatPolicy): AssetInclusion {
  if (asset.type === 'personal') return { included: false, reason: 'personal_use' };
  if (!asset.isZakatable) return { included: false, reason: 'not_zakatable' };

  if (asset.type === 'investment') {
    const kind = asset.investmentKind ?? 'trading';
    if (kind === 'long_term' && policy.longTermInvestments === 'exclude') {
      return { included: false, reason: 'long_term_investment' };
    }
  }

  if (asset.type === 'receivable') {
    const collectability = asset.collectability ?? 'collectible';
    if (collectability === 'bad') return { included: false, reason: 'bad_debt' };
    if (collectability === 'doubtful' && policy.doubtfulReceivables === 'exclude') {
      return { included: false, reason: 'doubtful_receivable' };
    }
  }

  return { included: true, reason: 'included' };
}

export interface LiabilityDeduction {
  totalMinor: number;
  applicableMinor: number;
  lines: ZakatLiabilityBreakdownLine[];
}

/**
 * Liability amounts selected by the policy. The result is not yet capped at the
 * eligible wealth; `calculateZakat` clamps it and marks the affected lines.
 */
export function deductibleLiabilities(
  liabilities: readonly ZakatLiability[],
  policy: ZakatPolicy,
): LiabilityDeduction {
  const totalMinor = liabilities.reduce(
    (total, liability) =>
      total + (Number.isFinite(liability.totalMinor) ? Math.max(0, liability.totalMinor) : 0),
    0,
  );

  const lines: ZakatLiabilityBreakdownLine[] = liabilities.map((liability) => {
    const total = Number.isFinite(liability.totalMinor)
      ? Math.max(0, Math.round(liability.totalMinor))
      : 0;
    const due = Number.isFinite(liability.dueMinor)
      ? Math.min(Math.max(0, Math.round(liability.dueMinor)), total)
      : 0;
    if (policy.liabilityDeduction === 'none') {
      return {
        liabilityId: liability.id,
        description: liability.description,
        amountMinor: 0,
        deducted: false,
        reason: 'not_deducted',
      };
    }
    const amount = policy.liabilityDeduction === 'all' ? total : due;
    return {
      liabilityId: liability.id,
      description: liability.description,
      amountMinor: amount,
      deducted: amount > 0,
      reason: amount > 0 ? 'deducted' : 'not_deducted',
    };
  });

  return {
    totalMinor,
    applicableMinor: lines.reduce(
      (total, line) => total + (line.deducted ? line.amountMinor : 0),
      0,
    ),
    lines,
  };
}
