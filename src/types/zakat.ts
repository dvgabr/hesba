/**
 * Zakat domain types.
 *
 * Money is stored in minor units (piasters for EGP), the same precision policy
 * the rest of the app uses. Dates that describe a calendar day are stored as
 * `YYYY-MM-DD` local dates, matching shopping lists and dues. Timestamps are
 * epoch milliseconds.
 *
 * A `ZakatCycle` is a confirmed, immutable snapshot. Asset, liability, price
 * and policy edits made afterwards never rewrite it; a correction creates a new
 * cycle and archives the old one.
 */

import type { CurrencyCode } from './domain';

export const ZAKAT_SCHEDULING_MODES = ['fixed', 'dynamic', 'manual'] as const;
export type ZakatSchedulingMode = (typeof ZAKAT_SCHEDULING_MODES)[number];

/** Preferred display calendar. Storage is always a Gregorian ISO date plus a Hijri label. */
export const ZAKAT_CALENDARS = ['hijri', 'gregorian'] as const;
export type ZakatCalendar = (typeof ZAKAT_CALENDARS)[number];

export const ZAKAT_NISAB_STANDARDS = ['gold', 'silver'] as const;
export type ZakatNisabStandard = (typeof ZAKAT_NISAB_STANDARDS)[number];

export const ZAKAT_ASSET_TYPES = [
  'cash',
  'gold',
  'silver',
  'investment',
  'business_inventory',
  'receivable',
  'personal',
] as const;
export type ZakatAssetType = (typeof ZAKAT_ASSET_TYPES)[number];

export const ZAKAT_INVESTMENT_KINDS = ['trading', 'long_term'] as const;
export type ZakatInvestmentKind = (typeof ZAKAT_INVESTMENT_KINDS)[number];

export const ZAKAT_COLLECTABILITY = ['collectible', 'doubtful', 'bad'] as const;
export type ZakatCollectability = (typeof ZAKAT_COLLECTABILITY)[number];

export const ZAKAT_LIABILITY_TYPES = ['debt', 'loan', 'installment', 'other'] as const;
export type ZakatLiabilityType = (typeof ZAKAT_LIABILITY_TYPES)[number];

export const ZAKAT_LIABILITY_DEDUCTIONS = ['none', 'due_now', 'all'] as const;
/** Which liabilities a calculation policy subtracts from eligible wealth. */
export type ZakatLiabilityDeduction = (typeof ZAKAT_LIABILITY_DEDUCTIONS)[number];

export const ZAKAT_HAWL_POLICIES = ['start_and_end', 'continuous'] as const;
export type ZakatHawlPolicy = (typeof ZAKAT_HAWL_POLICIES)[number];

export const ZAKAT_CYCLE_STATUSES = [
  'upcoming',
  'tracking_hawl',
  'due',
  'partially_paid',
  'fully_paid',
  'below_nisab',
  'archived',
] as const;
export type ZakatCycleStatus = (typeof ZAKAT_CYCLE_STATUSES)[number];

/** The eight categories of Quran 9:60. */
export const ZAKAT_RECIPIENT_CATEGORIES = [
  'poor',
  'needy',
  'administrators',
  'reconciled_hearts',
  'bondage',
  'debtors',
  'cause_of_allah',
  'traveler',
] as const;
export type ZakatRecipientCategory = (typeof ZAKAT_RECIPIENT_CATEGORIES)[number];

export const ZAKAT_PAYMENT_METHODS = ['cash', 'bank_transfer', 'mobile_wallet', 'other'] as const;
export type ZakatPaymentMethod = (typeof ZAKAT_PAYMENT_METHODS)[number];

export const ZAKAT_ENTITY_TYPES = ['asset', 'liability', 'cycle', 'payment', 'profile'] as const;
export type ZakatEntityType = (typeof ZAKAT_ENTITY_TYPES)[number];

export const ZAKAT_AUDIT_ACTIONS = [
  'created',
  'updated',
  'deleted',
  'confirmed',
  'payment_recorded',
  'payment_deleted',
  'archived',
  'settings_updated',
  'prices_updated',
] as const;
export type ZakatAuditAction = (typeof ZAKAT_AUDIT_ACTIONS)[number];

/** Why an asset was included or excluded; shown in the breakdown. */
export const ZAKAT_INCLUSION_REASONS = [
  'included',
  'not_zakatable',
  'personal_use',
  'long_term_investment',
  'doubtful_receivable',
  'bad_debt',
  'invalid_value',
  'missing_price',
] as const;
export type ZakatInclusionReason = (typeof ZAKAT_INCLUSION_REASONS)[number];

export const ZAKAT_WARNING_CODES = [
  'missing_nisab_price',
  'using_recorded_asset_value',
  'below_nisab',
  'no_eligible_assets',
  'wealth_dropped_below_nisab',
  'hawl_not_started',
] as const;
export type ZakatWarningCode = (typeof ZAKAT_WARNING_CODES)[number];

export interface ZakatReminderSettings {
  nisabReached: boolean;
  hawlStarted: boolean;
  days30: boolean;
  days7: boolean;
  dueDay: boolean;
  unpaidBalance: boolean;
  partialPayment: boolean;
  annualAssetReview: boolean;
}

/**
 * The jurisprudential choices a calculation uses. Every disputed position is
 * an explicit switch with a short user-facing explanation in the UI; the
 * engine never silently picks a ruling.
 */
export interface ZakatPolicy {
  nisabStandard: ZakatNisabStandard;
  /** Pure-gold grams in the gold Nisab (default 85 g ≈ 7.5 tola). */
  nisabGoldGrams: number;
  /** Pure-silver grams in the silver Nisab (default 595 g ≈ 52.5 tola). */
  nisabSilverGrams: number;
  /** 250 basis points = 2.5%. Integer math keeps the amount deterministic. */
  rateBasisPoints: number;
  liabilityDeduction: ZakatLiabilityDeduction;
  /** Shares held for trading are included; long-term holdings are disputed. */
  longTermInvestments: 'include' | 'exclude';
  /** Debts owed to the user that are doubtful or unlikely to be collected. */
  doubtfulReceivables: 'include' | 'exclude';
  /**
   * `start_and_end`: Nisab at the start and end of the Hawl is enough.
   * `continuous`: wealth must stay above Nisab throughout. The app cannot
   * observe every day offline, so it warns instead of resetting automatically.
   */
  hawlContinuity: ZakatHawlPolicy;
}

export interface ZakatProfile {
  schedulingMode: ZakatSchedulingMode;
  calendar: ZakatCalendar;
  policy: ZakatPolicy;
  /** Fixed-date mode: Hijri month/day, e.g. 9/1 for 1 Ramadan. */
  fixedHijriMonth?: number;
  fixedHijriDay?: number;
  /** Dynamic mode: the day eligible wealth first reached Nisab. */
  nisabReachedDate?: string;
  /** Dynamic and manual modes: first day of the Hawl. */
  hawlStartDate?: string;
  /** Manual mode: user-supplied expected due date. */
  manualDueDate?: string;
  /** Price of one gram of 24k (pure) gold, in the base currency's minor units. */
  goldPricePerGramMinor: number;
  /** Price of one gram of pure silver, in the base currency's minor units. */
  silverPricePerGramMinor: number;
  pricesUpdatedAt?: number;
  pricesSource?: 'manual' | 'market';
  reminders: ZakatReminderSettings;
  currency: CurrencyCode;
  /**
   * Savings records the user removed from Zakat on purpose. Sync keeps them
   * out, so deleting a holding in Zakat is not undone on the next import.
   */
  ignoredSavingsIds?: string[];
  updatedAt: number;
}

export interface ZakatAsset {
  id: string;
  name: string;
  type: ZakatAssetType;
  /** The currency the holding is recorded in. */
  currency: CurrencyCode;
  /**
   * Estimated value in the app's base currency, in minor units. For gold and
   * silver this is a fallback used when no current metal price is configured.
   */
  valueMinor: number;
  /** Amount before conversion, when the holding is in a foreign currency. */
  originalAmountMinor?: number;
  /** Units of the base currency per one unit of `currency` at recording time. */
  fxRate?: number;
  grams?: number;
  /** Gold purity, 1–24. */
  karat?: number;
  /** Silver purity as a fraction, e.g. 0.999. */
  purity?: number;
  investmentKind?: ZakatInvestmentKind;
  collectability?: ZakatCollectability;
  debtor?: string;
  expectedCollectionDate?: string;
  /** User classification; personal-use assets are excluded regardless. */
  isZakatable: boolean;
  notes?: string;
  /**
   * The Savings record this holding was copied from. Sync matches on it, so
   * editing the copy never loses the link and a later sync can update it.
   */
  savingsId?: string;
  /** The Savings record's `updatedAt` when it was last copied in. */
  savingsUpdatedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface ZakatLiability {
  id: string;
  description: string;
  type: ZakatLiabilityType;
  /** Whole outstanding balance in the base currency, in minor units. */
  totalMinor: number;
  /** Amount currently due (the next instalment / immediately payable debt). */
  dueMinor: number;
  dueDate?: string;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface ZakatAssetBreakdownLine {
  assetId: string;
  name: string;
  type: ZakatAssetType;
  valueMinor: number;
  included: boolean;
  reason: ZakatInclusionReason;
}

export interface ZakatLiabilityBreakdownLine {
  liabilityId: string;
  description: string;
  amountMinor: number;
  deducted: boolean;
  reason: 'deducted' | 'not_deducted' | 'clamped';
}

export interface ZakatWarning {
  code: ZakatWarningCode;
  /** Optional entity the warning belongs to (an asset id). */
  entityId?: string;
}

export interface ZakatCalculationBreakdown {
  /** True only when a Nisab price is available, so a due amount is meaningful. */
  canCalculate: boolean;
  totalAssetsMinor: number;
  eligibleAssetsMinor: number;
  excludedAssetsMinor: number;
  totalLiabilitiesMinor: number;
  applicableLiabilitiesMinor: number;
  netZakatableWealthMinor: number;
  nisabStandard: ZakatNisabStandard;
  nisabValueMinor: number;
  nisabReached: boolean;
  /** Positive when wealth exceeds Nisab; negative when short of it. */
  nisabGapMinor: number;
  rateBasisPoints: number;
  totalZakatDueMinor: number;
  assets: ZakatAssetBreakdownLine[];
  liabilities: ZakatLiabilityBreakdownLine[];
  warnings: ZakatWarning[];
}

export interface ZakatAssetSnapshot extends ZakatAssetBreakdownLine {
  currency: CurrencyCode;
  grams?: number;
  karat?: number;
  purity?: number;
  investmentKind?: ZakatInvestmentKind;
  collectability?: ZakatCollectability;
}

export interface ZakatLiabilitySnapshot extends ZakatLiabilityBreakdownLine {
  type: ZakatLiabilityType;
  totalMinor: number;
  dueMinor: number;
}

export interface ZakatCycle {
  id: string;
  /** First day of the tracked lunar year (`YYYY-MM-DD`). */
  startDate: string;
  /** Expected due date (`YYYY-MM-DD`). */
  dueDate: string;
  hijriYear: number;
  hijriMonth: number;
  hijriDay: number;
  nisabStandard: ZakatNisabStandard;
  nisabValueMinor: number;
  goldPricePerGramMinor: number;
  silverPricePerGramMinor: number;
  totalAssetsMinor: number;
  eligibleAssetsMinor: number;
  excludedAssetsMinor: number;
  applicableLiabilitiesMinor: number;
  netZakatableWealthMinor: number;
  rateBasisPoints: number;
  totalZakatDueMinor: number;
  totalPaidMinor: number;
  remainingMinor: number;
  assetSnapshot: ZakatAssetSnapshot[];
  liabilitySnapshot: ZakatLiabilitySnapshot[];
  breakdown: ZakatCalculationBreakdown;
  policySnapshot: ZakatPolicy;
  calculationPolicyVersion: string;
  status: ZakatCycleStatus;
  confirmedAt: number;
  archivedAt?: number;
  notes?: string;
  /** Set when this cycle replaces an archived one after an explicit correction. */
  correctionOf?: string;
  createdAt: number;
  updatedAt: number;
}

export interface ZakatPayment {
  id: string;
  cycleId: string;
  amountMinor: number;
  currency: CurrencyCode;
  /** Calendar day the payment was made (`YYYY-MM-DD`). */
  paymentDate: string;
  recipientName?: string;
  recipientCategory?: ZakatRecipientCategory;
  paymentMethod: ZakatPaymentMethod;
  notes?: string;
  receiptUri?: string;
  /** Paid before the cycle's due date, on purpose. */
  advance?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ZakatAuditLog {
  id: string;
  entityType: ZakatEntityType;
  entityId: string;
  action: ZakatAuditAction;
  /** JSON strings keep the log shape stable across schema changes. */
  previousValue?: string;
  newValue?: string;
  createdAt: number;
}

/** One row in the local `zakat` collection holds the whole feature. */
export interface ZakatState {
  id: string;
  profile: ZakatProfile;
  assets: ZakatAsset[];
  liabilities: ZakatLiability[];
  cycles: ZakatCycle[];
  payments: ZakatPayment[];
  auditLogs: ZakatAuditLog[];
}

/** Resolved schedule for the dashboard and cycle creation. */
export interface ZakatSchedule {
  mode: ZakatSchedulingMode;
  /** First day of the Hawl, when known. */
  startDate?: string;
  /** Next expected due date, when known. */
  dueDate?: string;
  /** Gregorian date of the fixed schedule, when applicable. */
  fixedDate?: string;
  hijriYear?: number;
  hijriMonth?: number;
  hijriDay?: number;
  /** Negative when the due date already passed. */
  daysRemaining?: number;
}
