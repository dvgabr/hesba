import {
  addDays,
  addHijriYears,
  daysBetween,
  hawlDueDate,
  hijriMonthLength,
  hijriToIso,
  hijriYearLength,
  isoToHijri,
  nextFixedHijriDate,
} from '../calendar';
import {
  deductibleLiabilities,
  inclusionOf,
  pureGoldGrams,
  silverPurity,
  valueAsset,
} from '../assets';
import { calculateNisab } from '../nisab';
import { DEFAULT_ZAKAT_POLICY } from '../policies';
import {
  calculateZakat,
  paymentProgressPercent,
  sumPaymentsMinor,
  zakatDueMinor,
} from '../zakat';
import { cycleWithPayments, deriveCycleStatus, hawlProgress, resolveSchedule } from '../hawl';
import type {
  ZakatAsset,
  ZakatCycle,
  ZakatLiability,
  ZakatPayment,
  ZakatPolicy,
  ZakatProfile,
} from '@/types';

const NOW = 1_700_000_000_000;

function asset(overrides: Partial<ZakatAsset> = {}): ZakatAsset {
  return {
    id: 'asset-1',
    name: 'Cash',
    type: 'cash',
    currency: 'EGP',
    valueMinor: 10_000_000,
    isZakatable: true,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function liability(overrides: Partial<ZakatLiability> = {}): ZakatLiability {
  return {
    id: 'liability-1',
    description: 'Rent',
    type: 'debt',
    totalMinor: 2_000_000,
    dueMinor: 500_000,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

const policy: ZakatPolicy = { ...DEFAULT_ZAKAT_POLICY };
const goldPricePerGramMinor = 500_000; // 5,000 EGP per gram
const silverPricePerGramMinor = 5_000; // 50 EGP per gram

function calculate(
  assets: ZakatAsset[],
  liabilities: ZakatLiability[] = [],
  overrides: Partial<ZakatPolicy> = {},
) {
  return calculateZakat({
    assets,
    liabilities,
    policy: { ...policy, ...overrides },
    goldPricePerGramMinor,
    silverPricePerGramMinor,
  });
}

describe('Hijri calendar', () => {
  it('converts the tabular Hijri epoch and known dates in both directions', () => {
    expect(hijriToIso(1445, 1, 1)).toBe('2023-07-19');
    expect(isoToHijri('2023-07-19')).toEqual({ year: 1445, month: 1, day: 1 });
    expect(hijriToIso(1447, 9, 1)).toBe('2026-02-18');
    expect(isoToHijri('2026-02-18')).toEqual({ year: 1447, month: 9, day: 1 });
  });

  it('has 29 or 30 day months and 354 or 355 day years', () => {
    for (let year = 1440; year <= 1460; year += 1) {
      for (let month = 1; month <= 12; month += 1) {
        expect([29, 30]).toContain(hijriMonthLength(year, month));
      }
      expect([354, 355]).toContain(hijriYearLength(year));
    }
  });

  it('adds a complete lunar year for the Hawl and keeps month and day', () => {
    const due = hawlDueDate('2026-01-01');
    const start = isoToHijri('2026-01-01');
    const end = isoToHijri(due);
    expect(end.year).toBe(start.year + 1);
    expect(end.month).toBe(start.month);
    expect(end.day).toBe(start.day);
    expect(daysBetween('2026-01-01', due)).toBeGreaterThanOrEqual(354);
    expect(daysBetween('2026-01-01', due)).toBeLessThanOrEqual(355);
  });

  it('clamps a 30th day that does not exist in the target year', () => {
    const start = hijriToIso(1445, 12, 30);
    expect(isoToHijri(start)).toEqual({ year: 1445, month: 12, day: 30 });
    const next = addHijriYears(start, 1);
    expect(isoToHijri(next)).toEqual({ year: 1446, month: 12, day: 29 });
  });

  it('returns the next fixed Hijri date on or after today, rolling to the next year', () => {
    const before = nextFixedHijriDate(9, 1, '2026-01-01');
    expect(before.iso).toBe('2026-02-18');
    expect(before.hijri.year).toBe(1447);

    const after = nextFixedHijriDate(9, 1, '2026-03-01');
    expect(after.iso).toBe('2027-02-08');
    expect(after.hijri.year).toBe(1448);

    const today = nextFixedHijriDate(9, 1, '2026-02-18');
    expect(today.iso).toBe('2026-02-18');
  });

  it('advances a date by whole days across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2027-01-01', '2026-12-31')).toBe(-1);
  });
});

describe('Nisab', () => {
  it('uses the selected metal, gram threshold and current price', () => {
    const silver = calculateNisab(policy, {
      goldPricePerGramMinor,
      silverPricePerGramMinor,
    });
    expect(silver.standard).toBe('silver');
    expect(silver.valueMinor).toBe(595 * 5_000);
    expect(silver.available).toBe(true);

    const gold = calculateNisab(
      { ...policy, nisabStandard: 'gold' },
      { goldPricePerGramMinor, silverPricePerGramMinor },
    );
    expect(gold.valueMinor).toBe(85 * 500_000);
  });

  it('is unavailable without a price, so no due amount can be produced', () => {
    const result = calculateNisab(policy, {
      goldPricePerGramMinor: 0,
      silverPricePerGramMinor: 0,
    });
    expect(result.available).toBe(false);
    expect(result.valueMinor).toBe(0);
  });

  it('honours a custom gram threshold without hardcoding a price', () => {
    const result = calculateNisab(
      { ...policy, nisabSilverGrams: 612.36 },
      { goldPricePerGramMinor, silverPricePerGramMinor },
    );
    expect(result.valueMinor).toBe(Math.round(612.36 * 5_000));
  });
});

describe('asset valuation', () => {
  it('derives gold value from pure grams and the current 24k price', () => {
    expect(pureGoldGrams({ grams: 10, karat: 21 })).toBeCloseTo(8.75);
    const value = valueAsset(
      asset({ type: 'gold', grams: 10, karat: 21, valueMinor: 1 }),
      { goldPricePerGramMinor, silverPricePerGramMinor },
    );
    expect(value.source).toBe('derived');
    expect(value.valueMinor).toBe(4_375_000);
  });

  it('derives silver value from weight and purity', () => {
    expect(silverPurity({ purity: 0.999 })).toBeCloseTo(0.999);
    const value = valueAsset(
      asset({ type: 'silver', grams: 100, purity: 0.999 }),
      { goldPricePerGramMinor, silverPricePerGramMinor },
    );
    expect(value.source).toBe('derived');
    expect(value.valueMinor).toBe(499_500);
  });

  it('falls back to the recorded value with a warning when no metal price is set', () => {
    const value = valueAsset(
      asset({ type: 'gold', grams: 10, karat: 24, valueMinor: 3_000_000 }),
      { goldPricePerGramMinor: 0, silverPricePerGramMinor: 0 },
    );
    expect(value.source).toBe('recorded');
    expect(value.valueMinor).toBe(3_000_000);
    expect(value.warning?.code).toBe('using_recorded_asset_value');
  });

  it('keeps cash and business inventory at their recorded value', () => {
    const value = valueAsset(asset({ type: 'business_inventory', valueMinor: 7_500_000 }), {
      goldPricePerGramMinor,
      silverPricePerGramMinor,
    });
    expect(value.source).toBe('recorded');
    expect(value.valueMinor).toBe(7_500_000);
  });
});

describe('asset inclusion policy', () => {
  it('excludes personal-use property even when mislabelled as zakatable', () => {
    const result = inclusionOf(asset({ type: 'personal', isZakatable: true }), policy);
    expect(result).toEqual({ included: false, reason: 'personal_use' });
  });

  it('excludes an asset the user marked as not zakatable', () => {
    expect(inclusionOf(asset({ isZakatable: false }), policy).reason).toBe('not_zakatable');
  });

  it('treats long-term investments according to the policy switch', () => {
    const holding = asset({ type: 'investment', investmentKind: 'long_term' });
    expect(inclusionOf(holding, policy)).toEqual({
      included: false,
      reason: 'long_term_investment',
    });
    expect(inclusionOf(holding, { ...policy, longTermInvestments: 'include' }).included).toBe(
      true,
    );
  });

  it('excludes doubtful and bad receivables under the default policy', () => {
    expect(
      inclusionOf(asset({ type: 'receivable', collectability: 'doubtful' }), policy).reason,
    ).toBe('doubtful_receivable');
    expect(
      inclusionOf(asset({ type: 'receivable', collectability: 'bad' }), policy).reason,
    ).toBe('bad_debt');
    expect(
      inclusionOf(
        asset({ type: 'receivable', collectability: 'doubtful' }),
        { ...policy, doubtfulReceivables: 'include' },
      ).included,
    ).toBe(true);
  });
});

describe('liability deduction policy', () => {
  it('deducts only the amount currently due in the default policy', () => {
    const result = deductibleLiabilities([liability()], policy);
    expect(result.totalMinor).toBe(2_000_000);
    expect(result.applicableMinor).toBe(500_000);
    expect(result.lines[0]?.reason).toBe('deducted');
  });

  it('deducts the whole outstanding balance when the policy says all', () => {
    const result = deductibleLiabilities([liability()], { ...policy, liabilityDeduction: 'all' });
    expect(result.applicableMinor).toBe(2_000_000);
  });

  it('deducts nothing when the policy says none', () => {
    const result = deductibleLiabilities([liability()], { ...policy, liabilityDeduction: 'none' });
    expect(result.applicableMinor).toBe(0);
    expect(result.lines[0]?.reason).toBe('not_deducted');
  });
});

describe('calculateZakat', () => {
  it('does not charge Zakat below Nisab', () => {
    const result = calculate([asset({ valueMinor: 1_000_000 })]);
    expect(result.nisabReached).toBe(false);
    expect(result.totalZakatDueMinor).toBe(0);
    expect(result.nisabGapMinor).toBe(1_000_000 - 595 * 5_000);
  });

  it('applies 2.5% to net wealth at or above the silver Nisab', () => {
    const result = calculate([asset({ valueMinor: 10_000_000 })]);
    expect(result.nisabReached).toBe(true);
    expect(result.netZakatableWealthMinor).toBe(10_000_000);
    expect(result.totalZakatDueMinor).toBe(250_000);
  });

  it('subtracts deductible liabilities before testing Nisab and charging', () => {
    const result = calculate([asset({ valueMinor: 3_000_000 })], [liability()]);
    expect(result.totalLiabilitiesMinor).toBe(2_000_000);
    expect(result.applicableLiabilitiesMinor).toBe(500_000);
    expect(result.netZakatableWealthMinor).toBe(2_500_000);
    expect(result.nisabReached).toBe(false);
    expect(result.totalZakatDueMinor).toBe(0);
  });

  it('caps liabilities at eligible wealth and marks the clamped line', () => {
    const result = calculate(
      [asset({ valueMinor: 1_000_000 })],
      [liability({ totalMinor: 5_000_000, dueMinor: 5_000_000 })],
      { liabilityDeduction: 'all' },
    );
    expect(result.applicableLiabilitiesMinor).toBe(1_000_000);
    expect(result.netZakatableWealthMinor).toBe(0);
    expect(result.liabilities[0]?.reason).toBe('clamped');
    expect(result.totalZakatDueMinor).toBe(0);
  });

  it('rounds the due amount to the nearest minor unit', () => {
    expect(zakatDueMinor(10_000_050, 250)).toBe(250_001);
    expect(zakatDueMinor(10_000_000, 250)).toBe(250_000);
    expect(zakatDueMinor(-1, 250)).toBe(0);
    expect(zakatDueMinor(Number.NaN, 250)).toBe(0);
  });

  it('mixes included and excluded assets and explains every line', () => {
    const result = calculate([
      asset({ id: 'cash', valueMinor: 5_000_000 }),
      asset({ id: 'home', type: 'personal', valueMinor: 50_000_000 }),
      asset({ id: 'gold', type: 'gold', grams: 85, karat: 24 }),
    ]);
    expect(result.totalAssetsMinor).toBe(97_500_000);
    expect(result.eligibleAssetsMinor).toBe(47_500_000);
    expect(result.assets.find((line) => line.assetId === 'home')?.reason).toBe('personal_use');
    expect(result.assets.find((line) => line.assetId === 'gold')?.valueMinor).toBe(42_500_000);
  });

  it('refuses to calculate without a Nisab price and flags missing values', () => {
    const result = calculateZakat({
      assets: [asset()],
      liabilities: [],
      policy,
      goldPricePerGramMinor: 0,
      silverPricePerGramMinor: 0,
    });
    expect(result.canCalculate).toBe(false);
    expect(result.totalZakatDueMinor).toBe(0);
    expect(result.warnings.map((warning) => warning.code)).toContain('missing_nisab_price');
  });

  it('flags an asset with neither a price nor a recorded value instead of counting it', () => {
    const result = calculateZakat({
      assets: [asset({ id: 'gold', type: 'gold', grams: 10, karat: 24, valueMinor: 0 })],
      liabilities: [],
      policy,
      goldPricePerGramMinor: 0,
      silverPricePerGramMinor: 0,
    });
    const line = result.assets.find((row) => row.assetId === 'gold');
    expect(line?.included).toBe(false);
    expect(line?.reason).toBe('invalid_value');
    expect(result.warnings.map((warning) => warning.code)).toContain(
      'using_recorded_asset_value',
    );
  });
});

const payments: ZakatPayment[] = [
    {
      id: 'p1',
      cycleId: 'c1',
      amountMinor: 40_000,
      currency: 'EGP',
      paymentDate: '2026-01-01',
      paymentMethod: 'cash',
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: 'p2',
      cycleId: 'c1',
      amountMinor: 60_000,
      currency: 'EGP',
      paymentDate: '2026-02-01',
      paymentMethod: 'bank_transfer',
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: 'p3',
      cycleId: 'c2',
      amountMinor: 10_000,
      currency: 'EGP',
      paymentDate: '2026-02-01',
      paymentMethod: 'cash',
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];

describe('payment totals', () => {
  it('sums only the payments of the requested cycle and ignores invalid values', () => {
    expect(sumPaymentsMinor(payments, 'c1')).toBe(100_000);
    expect(
      sumPaymentsMinor([...payments, { cycleId: 'c1', amountMinor: Number.NaN }], 'c1'),
    ).toBe(100_000);
  });

  it('caps display progress at 100% and handles a zero due amount', () => {
    expect(paymentProgressPercent(50_000, 100_000)).toBe(50);
    expect(paymentProgressPercent(150_000, 100_000)).toBe(100);
    expect(paymentProgressPercent(0, 0)).toBe(0);
  });
});

describe('cycle status and Hawl', () => {
  function cycle(overrides: Partial<ZakatCycle> = {}): ZakatCycle {
    return {
      id: 'c1',
      startDate: '2026-01-01',
      dueDate: '2027-01-01',
      hijriYear: 1448,
      hijriMonth: 7,
      hijriDay: 22,
      nisabStandard: 'silver',
      nisabValueMinor: 2_975_000,
      goldPricePerGramMinor,
      silverPricePerGramMinor,
      totalAssetsMinor: 10_000_000,
      eligibleAssetsMinor: 10_000_000,
      excludedAssetsMinor: 0,
      applicableLiabilitiesMinor: 0,
      netZakatableWealthMinor: 10_000_000,
      rateBasisPoints: 250,
      totalZakatDueMinor: 250_000,
      totalPaidMinor: 0,
      remainingMinor: 250_000,
      assetSnapshot: [],
      liabilitySnapshot: [],
      breakdown: calculate([asset()]),
      policySnapshot: policy,
      calculationPolicyVersion: '1.0.0',
      status: 'upcoming',
      confirmedAt: NOW,
      createdAt: NOW,
      updatedAt: NOW,
      ...overrides,
    };
  }

  it('derives every status from dates and payments instead of stored state', () => {
    expect(deriveCycleStatus({ dueDate: '2027-01-01', zakatDueMinor: 0, paidMinor: 0, today: '2026-01-01' })).toBe('below_nisab');
    expect(deriveCycleStatus({ dueDate: '2027-01-01', zakatDueMinor: 250, paidMinor: 250, today: '2026-01-01' })).toBe('fully_paid');
    expect(deriveCycleStatus({ dueDate: '2027-01-01', zakatDueMinor: 250, paidMinor: 100, today: '2026-01-01' })).toBe('partially_paid');
    expect(deriveCycleStatus({ dueDate: '2026-01-01', zakatDueMinor: 250, paidMinor: 0, today: '2026-01-01' })).toBe('due');
    expect(deriveCycleStatus({ dueDate: '2026-03-01', zakatDueMinor: 250, paidMinor: 0, startDate: '2026-01-01', today: '2026-02-01' })).toBe('tracking_hawl');
    expect(deriveCycleStatus({ dueDate: '2026-03-01', zakatDueMinor: 250, paidMinor: 0, startDate: '2026-02-15', today: '2026-02-01' })).toBe('upcoming');
    expect(deriveCycleStatus({ dueDate: '2026-03-01', zakatDueMinor: 250, paidMinor: 0, today: '2026-02-01', archived: true })).toBe('archived');
  });

  it('applies payment totals and caps the remaining balance at zero', () => {
    const updated = cycleWithPayments(cycle(), payments, '2026-06-01');
    expect(updated.totalPaidMinor).toBe(100_000);
    expect(updated.remainingMinor).toBe(150_000);
    expect(updated.status).toBe('partially_paid');
  });

  it('computes Hawl progress from start, due and today', () => {
    expect(hawlProgress('2026-01-01', '2026-01-11', '2026-01-06')).toBeCloseTo(0.5);
    expect(hawlProgress('2026-01-01', '2026-01-11', '2025-12-01')).toBe(0);
    expect(hawlProgress('2026-01-01', '2026-01-11', '2026-02-01')).toBe(1);
    expect(hawlProgress('bad', '2026-01-11', '2026-01-06')).toBe(0);
  });
});

describe('schedule resolution', () => {
  function profile(overrides: Partial<ZakatProfile> = {}): ZakatProfile {
    return {
      schedulingMode: 'dynamic',
      calendar: 'hijri',
      policy,
      fixedHijriMonth: 9,
      fixedHijriDay: 1,
      goldPricePerGramMinor,
      silverPricePerGramMinor,
      reminders: {
        nisabReached: true,
        hawlStarted: true,
        days30: true,
        days7: true,
        dueDay: true,
        unpaidBalance: true,
        partialPayment: true,
        annualAssetReview: true,
      },
      currency: 'EGP',
      updatedAt: NOW,
      ...overrides,
    };
  }

  it('uses the Hawl start in dynamic mode and falls back to the Nisab date', () => {
    const fromHawl = resolveSchedule(profile({ hawlStartDate: '2026-01-01' }), '2026-06-01');
    expect(fromHawl.dueDate).toBe(hawlDueDate('2026-01-01'));
    expect(fromHawl.startDate).toBe('2026-01-01');

    const fromNisab = resolveSchedule(profile({ nisabReachedDate: '2026-01-01' }), '2026-06-01');
    expect(fromNisab.dueDate).toBe(hawlDueDate('2026-01-01'));
  });

  it('returns no due date in dynamic mode without a start date', () => {
    expect(resolveSchedule(profile(), '2026-06-01')).toEqual({ mode: 'dynamic' });
  });

  it('resolves a fixed Hijri month and day', () => {
    const fixed = resolveSchedule(
      profile({ schedulingMode: 'fixed', fixedHijriMonth: 9, fixedHijriDay: 1 }),
      '2026-01-01',
    );
    expect(fixed.dueDate).toBe('2026-02-18');
    expect(fixed.hijriMonth).toBe(9);
    expect(fixed.daysRemaining).toBe(daysBetween('2026-01-01', '2026-02-18'));
  });

  it('lets manual mode override the due date while deriving it from the start otherwise', () => {
    const manual = resolveSchedule(
      profile({
        schedulingMode: 'manual',
        hawlStartDate: '2026-01-01',
        manualDueDate: '2026-12-15',
      }),
      '2026-06-01',
    );
    expect(manual.dueDate).toBe('2026-12-15');

    const derived = resolveSchedule(
      profile({ schedulingMode: 'manual', hawlStartDate: '2026-01-01' }),
      '2026-06-01',
    );
    expect(derived.dueDate).toBe(hawlDueDate('2026-01-01'));
  });
});
