import type {
  ZakatAsset,
  ZakatCalculationBreakdown,
  ZakatLiability,
  ZakatPolicy,
  ZakatWarning,
} from '@/types';
import { deductibleLiabilities, inclusionOf, valueAsset, type ZakatMetalPrices } from './assets';
import { calculateNisab } from './nisab';

export interface ZakatCalculationInput {
  assets: readonly ZakatAsset[];
  liabilities: readonly ZakatLiability[];
  policy: ZakatPolicy;
  goldPricePerGramMinor: number;
  silverPricePerGramMinor: number;
}

function nonNegativeInt(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
}

/** 2.5% in basis points, rounded to the nearest minor unit. */
export function zakatDueMinor(netWealthMinor: number, rateBasisPoints: number): number {
  if (!Number.isFinite(netWealthMinor) || netWealthMinor <= 0) return 0;
  const rate = nonNegativeInt(rateBasisPoints);
  return Math.round((netWealthMinor * rate) / 10_000);
}

/**
 * The complete, UI-independent calculation.
 *
 * Order of operations:
 * 1. value every asset (precious metals from weight × current price);
 * 2. classify it as included/excluded under the selected policy;
 * 3. sum eligible and excluded wealth;
 * 4. subtract the liability amounts the policy allows, capped at eligible wealth;
 * 5. compare the net figure with the chosen Nisab;
 * 6. apply 2.5% only when Nisab is reached.
 *
 * The function is deterministic: every input is explicit and every output is an
 * integer number of minor units.
 */
export function calculateZakat(input: ZakatCalculationInput): ZakatCalculationBreakdown {
  const { assets, liabilities, policy } = input;
  const prices: ZakatMetalPrices = {
    goldPricePerGramMinor: input.goldPricePerGramMinor,
    silverPricePerGramMinor: input.silverPricePerGramMinor,
  };
  const warnings: ZakatWarning[] = [];

  let totalAssets = 0;
  let eligibleAssets = 0;
  let excludedAssets = 0;

  const assetLines = assets.map((asset) => {
    const valuation = valueAsset(asset, prices);
    const inclusion = inclusionOf(asset, policy);
    let included = inclusion.included;
    let reason = inclusion.reason;

    // A positive value is required for the asset to contribute. A holding with
    // no price and no recorded value is flagged instead of counted as zero.
    if (included && valuation.valueMinor <= 0) {
      included = false;
      reason = valuation.source === 'invalid' ? 'invalid_value' : 'missing_price';
    }
    if (valuation.warning) warnings.push(valuation.warning);

    totalAssets += valuation.valueMinor;
    if (included) eligibleAssets += valuation.valueMinor;
    else excludedAssets += valuation.valueMinor;

    return {
      assetId: asset.id,
      name: asset.name,
      type: asset.type,
      valueMinor: valuation.valueMinor,
      included,
      reason,
    };
  });

  const deduction = deductibleLiabilities(liabilities, policy);
  let budget = eligibleAssets;
  let applicableLiabilities = 0;
  const liabilityLines = deduction.lines.map((line) => {
    if (!line.deducted || line.amountMinor <= 0) return line;
    const taken = Math.min(line.amountMinor, budget);
    budget -= taken;
    applicableLiabilities += taken;
    return {
      ...line,
      amountMinor: taken,
      reason: taken < line.amountMinor ? ('clamped' as const) : ('deducted' as const),
    };
  });

  const netWealth = Math.max(0, eligibleAssets - applicableLiabilities);
  const nisab = calculateNisab(policy, prices);

  if (!nisab.available) warnings.push({ code: 'missing_nisab_price' });
  if (eligibleAssets <= 0) warnings.push({ code: 'no_eligible_assets' });

  const nisabReached = nisab.available && netWealth >= nisab.valueMinor;
  if (nisab.available && !nisabReached) warnings.push({ code: 'below_nisab' });

  const rateBasisPoints = nonNegativeInt(policy.rateBasisPoints || 250);
  const totalZakatDue = nisabReached ? zakatDueMinor(netWealth, rateBasisPoints) : 0;

  return {
    canCalculate: nisab.available,
    totalAssetsMinor: totalAssets,
    eligibleAssetsMinor: eligibleAssets,
    excludedAssetsMinor: excludedAssets,
    totalLiabilitiesMinor: deduction.totalMinor,
    applicableLiabilitiesMinor: applicableLiabilities,
    netZakatableWealthMinor: netWealth,
    nisabStandard: nisab.standard,
    nisabValueMinor: nisab.valueMinor,
    nisabReached,
    nisabGapMinor: netWealth - nisab.valueMinor,
    rateBasisPoints,
    totalZakatDueMinor: totalZakatDue,
    assets: assetLines,
    liabilities: liabilityLines,
    warnings,
  };
}

/** Share of the due amount already paid, 0–100, capped at 100 for display. */
export function paymentProgressPercent(paidMinor: number, dueMinor: number): number {
  if (!Number.isFinite(dueMinor) || dueMinor <= 0) return 0;
  const paid = Number.isFinite(paidMinor) ? Math.max(0, paidMinor) : 0;
  return Math.min(100, Math.round((paid / dueMinor) * 100));
}

export function sumPaymentsMinor(
  payments: readonly { cycleId: string; amountMinor: number }[],
  cycleId: string,
): number {
  return payments.reduce(
    (total, payment) =>
      payment.cycleId === cycleId ? total + nonNegativeInt(payment.amountMinor) : total,
    0,
  );
}
