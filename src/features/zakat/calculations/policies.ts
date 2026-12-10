import { DEFAULT_CURRENCY } from '@/constants/config';
import type {
  CurrencyCode,
  ZakatAsset,
  ZakatCycle,
  ZakatLiability,
  ZakatPayment,
  ZakatPolicy,
  ZakatProfile,
  ZakatReminderSettings,
  ZakatState,
} from '@/types';

/** Bumped whenever a default or calculation rule changes in a breaking way. */
export const ZAKAT_POLICY_VERSION = '1.0.0';

/** The single row that holds the whole feature in the local `zakat` collection. */
export const ZAKAT_STATE_ID = 'zakat-state';

/**
 * Defaults follow the majority contemporary position for monetary wealth:
 * silver Nisab (lower threshold, generally more beneficial to recipients),
 * only currently-due liabilities deducted, long-term share holdings excluded
 * until their underlying zakatable assets can be valued, doubtful receivables
 * excluded until collected, and Nisab at the start and end of the Hawl.
 *
 * These are defaults, not claims of exclusivity. The settings screen lets the
 * user change each disputed choice and explains the difference.
 */
export const DEFAULT_ZAKAT_POLICY: ZakatPolicy = {
  nisabStandard: 'silver',
  nisabGoldGrams: 85,
  nisabSilverGrams: 595,
  rateBasisPoints: 250,
  liabilityDeduction: 'due_now',
  longTermInvestments: 'exclude',
  doubtfulReceivables: 'exclude',
  hawlContinuity: 'start_and_end',
};

export const DEFAULT_ZAKAT_REMINDERS: ZakatReminderSettings = {
  nisabReached: true,
  hawlStarted: true,
  days30: true,
  days7: true,
  dueDay: true,
  unpaidBalance: true,
  partialPayment: true,
  annualAssetReview: true,
};

export function createDefaultZakatProfile(
  now = Date.now(),
  currency: CurrencyCode = DEFAULT_CURRENCY,
): ZakatProfile {
  return {
    schedulingMode: 'dynamic',
    calendar: 'hijri',
    policy: { ...DEFAULT_ZAKAT_POLICY },
    fixedHijriMonth: 9,
    fixedHijriDay: 1,
    goldPricePerGramMinor: 0,
    silverPricePerGramMinor: 0,
    reminders: { ...DEFAULT_ZAKAT_REMINDERS },
    currency,
    updatedAt: now,
  };
}

export function createDefaultZakatState(
  now = Date.now(),
  currency: CurrencyCode = DEFAULT_CURRENCY,
): ZakatState {
  return {
    id: ZAKAT_STATE_ID,
    profile: createDefaultZakatProfile(now, currency),
    assets: [],
    liabilities: [],
    cycles: [],
    payments: [],
    auditLogs: [],
  };
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function integerOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
}

function stringOrUndefined(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function normalizePolicy(raw: unknown): ZakatPolicy {
  const value = (raw ?? {}) as Partial<ZakatPolicy>;
  const policy = { ...DEFAULT_ZAKAT_POLICY, ...value };
  const nisabStandard =
    value.nisabStandard === 'gold' || value.nisabStandard === 'silver'
      ? value.nisabStandard
      : DEFAULT_ZAKAT_POLICY.nisabStandard;
  const liabilityDeduction =
    value.liabilityDeduction === 'none' ||
    value.liabilityDeduction === 'due_now' ||
    value.liabilityDeduction === 'all'
      ? value.liabilityDeduction
      : DEFAULT_ZAKAT_POLICY.liabilityDeduction;
  const longTermInvestments =
    value.longTermInvestments === 'include' || value.longTermInvestments === 'exclude'
      ? value.longTermInvestments
      : DEFAULT_ZAKAT_POLICY.longTermInvestments;
  const doubtfulReceivables =
    value.doubtfulReceivables === 'include' || value.doubtfulReceivables === 'exclude'
      ? value.doubtfulReceivables
      : DEFAULT_ZAKAT_POLICY.doubtfulReceivables;
  const hawlContinuity =
    value.hawlContinuity === 'continuous' || value.hawlContinuity === 'start_and_end'
      ? value.hawlContinuity
      : DEFAULT_ZAKAT_POLICY.hawlContinuity;
  return {
    nisabStandard,
    nisabGoldGrams: clamp(numberOr(policy.nisabGoldGrams, 85), 1, 1000),
    nisabSilverGrams: clamp(numberOr(policy.nisabSilverGrams, 595), 1, 10_000),
    // The rate is fixed at 2.5% for monetary wealth; a future policy may change it.
    rateBasisPoints: 250,
    liabilityDeduction,
    longTermInvestments,
    doubtfulReceivables,
    hawlContinuity,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalizeReminders(raw: unknown): ZakatReminderSettings {
  return { ...DEFAULT_ZAKAT_REMINDERS, ...(raw as Partial<ZakatReminderSettings> | undefined) };
}

/** Brings a stored row up to the current shape without touching history. */
export function normalizeZakatState(raw: unknown, now = Date.now()): ZakatState {
  const value = (raw ?? {}) as Partial<ZakatState>;
  const profileRaw = (value.profile ?? {}) as Partial<ZakatProfile>;
  const policy = normalizePolicy(profileRaw.policy);
  const schedulingMode =
    profileRaw.schedulingMode === 'fixed' ||
    profileRaw.schedulingMode === 'dynamic' ||
    profileRaw.schedulingMode === 'manual'
      ? profileRaw.schedulingMode
      : 'dynamic';
  const calendar =
    profileRaw.calendar === 'gregorian' || profileRaw.calendar === 'hijri'
      ? profileRaw.calendar
      : 'hijri';
  const currency =
    profileRaw.currency === 'EGP' || profileRaw.currency === 'USD' || profileRaw.currency === 'SAR'
      ? profileRaw.currency
      : DEFAULT_CURRENCY;
  return {
    id: ZAKAT_STATE_ID,
    profile: {
      schedulingMode,
      calendar,
      policy,
      fixedHijriMonth: integerOr(profileRaw.fixedHijriMonth, 9),
      fixedHijriDay: integerOr(profileRaw.fixedHijriDay, 1),
      nisabReachedDate: stringOrUndefined(profileRaw.nisabReachedDate),
      hawlStartDate: stringOrUndefined(profileRaw.hawlStartDate),
      manualDueDate: stringOrUndefined(profileRaw.manualDueDate),
      goldPricePerGramMinor: Math.max(0, integerOr(profileRaw.goldPricePerGramMinor, 0)),
      silverPricePerGramMinor: Math.max(0, integerOr(profileRaw.silverPricePerGramMinor, 0)),
      pricesUpdatedAt:
        typeof profileRaw.pricesUpdatedAt === 'number' && Number.isFinite(profileRaw.pricesUpdatedAt)
          ? profileRaw.pricesUpdatedAt
          : undefined,
      pricesSource:
        profileRaw.pricesSource === 'market' || profileRaw.pricesSource === 'manual'
          ? profileRaw.pricesSource
          : undefined,
      reminders: normalizeReminders(profileRaw.reminders),
      currency,
      ignoredSavingsIds: Array.isArray(profileRaw.ignoredSavingsIds)
        ? profileRaw.ignoredSavingsIds.filter(
            (id): id is string => typeof id === 'string' && id.length > 0,
          )
        : undefined,
      updatedAt: numberOr(profileRaw.updatedAt, now),
    },
    assets: Array.isArray(value.assets) ? (value.assets as ZakatAsset[]) : [],
    liabilities: Array.isArray(value.liabilities) ? (value.liabilities as ZakatLiability[]) : [],
    cycles: Array.isArray(value.cycles) ? (value.cycles as ZakatCycle[]) : [],
    payments: Array.isArray(value.payments) ? (value.payments as ZakatPayment[]) : [],
    auditLogs: Array.isArray(value.auditLogs) ? (value.auditLogs as ZakatState['auditLogs']) : [],
  };
}
