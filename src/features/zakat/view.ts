import type {
  ZakatAsset,
  ZakatCalculationBreakdown,
  ZakatCycle,
  ZakatLiability,
  ZakatPayment,
  ZakatProfile,
  ZakatSchedule,
  ZakatState,
  ZakatWarning,
} from '@/types';
import {
  calculateZakat,
  cycleWithPayments,
  daysBetween,
  hawlProgress,
  isoFromTimestamp,
  resolveSchedule,
  todayIso,
} from './calculations';

export type ZakatEventKind =
  | 'nisab_reached'
  | 'hawl_start'
  | 'due_30'
  | 'due_7'
  | 'due_today'
  | 'unpaid_balance'
  | 'partial_payment'
  | 'asset_review';

export interface ZakatEvent {
  key: string;
  kind: ZakatEventKind;
  /** `YYYY-MM-DD` when the event has a date. */
  date?: string;
  daysRemaining?: number;
  /** Some events require an action before they have a date. */
  actionable: boolean;
}

export interface ZakatTotals {
  dueMinor: number;
  paidMinor: number;
  remainingMinor: number;
  cycleCount: number;
}

export interface ZakatDashboard {
  profile: ZakatProfile;
  schedule: ZakatSchedule;
  breakdown: ZakatCalculationBreakdown;
  /** All cycles, newest first, with payment totals applied. */
  cycles: ZakatCycle[];
  /** The cycle the dashboard summarizes: latest non-archived, else latest. */
  currentCycle?: ZakatCycle;
  totals: ZakatTotals;
  payments: ZakatPayment[];
  recentPayments: ZakatPayment[];
  assets: ZakatAsset[];
  liabilities: ZakatLiability[];
  assetsNeedingReview: ZakatAsset[];
  events: ZakatEvent[];
  warnings: ZakatWarning[];
  hawlProgress: number;
}

const LUNAR_YEAR_DAYS = 354;

/** Overdue by more than a day, used to warn without auto-changing any cycle. */
function isPast(date: string, today: string): boolean {
  return daysBetween(today, date) < 0;
}

export function zakatTotals(
  cycles: readonly ZakatCycle[],
  _payments: readonly ZakatPayment[],
): ZakatTotals {
  // Cycles already carry totals applied by `cycleWithPayments`.
  return cycles.reduce<ZakatTotals>(
    (totals, cycle) => {
      if (cycle.archivedAt) return totals;
      totals.dueMinor += cycle.totalZakatDueMinor;
      totals.paidMinor += cycle.totalPaidMinor;
      totals.remainingMinor += cycle.remainingMinor;
      totals.cycleCount += 1;
      return totals;
    },
    { dueMinor: 0, paidMinor: 0, remainingMinor: 0, cycleCount: 0 },
  );
}

export function currentZakatCycle(
  cycles: readonly ZakatCycle[],
): ZakatCycle | undefined {
  const active = cycles.filter((cycle) => cycle.archivedAt === undefined);
  const pool = active.length > 0 ? active : cycles;
  return [...pool].sort((a, b) => (a.dueDate < b.dueDate ? 1 : a.dueDate > b.dueDate ? -1 : 0))[0];
}

/** Assets whose valuation has not been refreshed for a lunar year. */
export function assetsNeedingReview(assets: readonly ZakatAsset[], today: string): ZakatAsset[] {
  return assets.filter((asset) => {
    if (!Number.isFinite(asset.updatedAt)) return true;
    return daysBetween(isoFromTimestamp(asset.updatedAt), today) >= LUNAR_YEAR_DAYS;
  });
}

function eventsFor(
  profile: ZakatProfile,
  schedule: ZakatSchedule,
  breakdown: ZakatCalculationBreakdown,
  current: ZakatCycle | undefined,
  assets: readonly ZakatAsset[],
  today: string,
): ZakatEvent[] {
  const events: ZakatEvent[] = [];
  const reminders = profile.reminders;
  const days = schedule.daysRemaining;

  if (
    reminders.nisabReached &&
    profile.schedulingMode === 'dynamic' &&
    !profile.hawlStartDate &&
    breakdown.nisabReached
  ) {
    events.push({ key: 'nisab', kind: 'nisab_reached', actionable: true });
  }

  if (reminders.hawlStarted && profile.hawlStartDate) {
    events.push({
      key: 'hawl-start',
      kind: 'hawl_start',
      date: profile.hawlStartDate,
      daysRemaining: daysBetween(today, profile.hawlStartDate),
      actionable: false,
    });
  }

  if (schedule.dueDate) {
    if (days !== undefined) {
      if (reminders.days30 && days <= 30 && days > 7) {
        events.push({
          key: 'due-30',
          kind: 'due_30',
          date: schedule.dueDate,
          daysRemaining: days,
          actionable: false,
        });
      }
      if (reminders.days7 && days <= 7 && days > 0) {
        events.push({
          key: 'due-7',
          kind: 'due_7',
          date: schedule.dueDate,
          daysRemaining: days,
          actionable: false,
        });
      }
      if (reminders.dueDay && days <= 0) {
        events.push({
          key: 'due-today',
          kind: 'due_today',
          date: schedule.dueDate,
          daysRemaining: days,
          actionable: false,
        });
      }
    }
  }

  if (current && current.remainingMinor > 0 && reminders.unpaidBalance) {
    events.push({ key: 'unpaid', kind: 'unpaid_balance', actionable: true });
    if (current.status === 'partially_paid' && reminders.partialPayment) {
      events.push({ key: 'partial', kind: 'partial_payment', actionable: true });
    }
  }

  const stale = assetsNeedingReview(assets, today);
  if (stale.length > 0 && reminders.annualAssetReview) {
    events.push({
      key: 'asset-review',
      kind: 'asset_review',
      actionable: true,
    });
  }

  return events;
}

/**
 * Everything the dashboard and history screens need, derived from the stored
 * state. Pure, so the same numbers can be asserted in tests without a renderer.
 */
export function buildZakatDashboard(state: ZakatState, today = todayIso()): ZakatDashboard {
  const profile = state.profile;
  const schedule = resolveSchedule(profile, today);
  const breakdown = calculateZakat({
    assets: state.assets,
    liabilities: state.liabilities,
    policy: profile.policy,
    goldPricePerGramMinor: profile.goldPricePerGramMinor,
    silverPricePerGramMinor: profile.silverPricePerGramMinor,
  });
  const cycles = state.cycles
    .map((cycle) => cycleWithPayments(cycle, state.payments, today))
    .sort((a, b) => (a.dueDate < b.dueDate ? 1 : a.dueDate > b.dueDate ? -1 : 0));
  const current = currentZakatCycle(cycles);
  const totals = zakatTotals(cycles, state.payments);
  const payments = [...state.payments].sort((a, b) => {
    if (a.paymentDate !== b.paymentDate) return a.paymentDate < b.paymentDate ? 1 : -1;
    return b.createdAt - a.createdAt;
  });
  const warnings = [...breakdown.warnings];
  if (
    profile.schedulingMode === 'dynamic' &&
    profile.hawlStartDate &&
    !breakdown.nisabReached &&
    breakdown.canCalculate
  ) {
    // Never reset Hawl automatically: the selected policy decides, and the user
    // is told to review it.
    warnings.push({ code: 'wealth_dropped_below_nisab' });
  }
  if (profile.schedulingMode === 'dynamic' && !profile.hawlStartDate) {
    warnings.push({ code: 'hawl_not_started' });
  }

  return {
    profile,
    schedule,
    breakdown,
    cycles,
    currentCycle: current,
    totals,
    payments,
    recentPayments: payments.slice(0, 5),
    assets: state.assets,
    liabilities: state.liabilities,
    assetsNeedingReview: assetsNeedingReview(state.assets, today),
    events: eventsFor(profile, schedule, breakdown, current, state.assets, today),
    warnings,
    hawlProgress:
      profile.hawlStartDate && schedule.dueDate
        ? hawlProgress(profile.hawlStartDate, schedule.dueDate, today)
        : 0,
  };
}

export function findZakatCycle(state: ZakatState, cycleId: string, today = todayIso()): ZakatCycle | undefined {
  const cycle = state.cycles.find((row) => row.id === cycleId);
  return cycle ? cycleWithPayments(cycle, state.payments, today) : undefined;
}

/** Payments for one cycle, newest first. */
export function cyclePayments(state: ZakatState, cycleId: string): ZakatPayment[] {
  return state.payments
    .filter((payment) => payment.cycleId === cycleId)
    .sort((a, b) => {
      if (a.paymentDate !== b.paymentDate) return a.paymentDate < b.paymentDate ? 1 : -1;
      return b.createdAt - a.createdAt;
    });
}

/** Lifetime totals for the history screen, excluding cycles a correction replaced. */
export function lifetimeZakatTotals(cycles: readonly ZakatCycle[]): ZakatTotals {
  const superseded = new Set(
    cycles
      .map((cycle) => cycle.correctionOf)
      .filter((id): id is string => id !== undefined),
  );
  return cycles
    .filter((cycle) => !superseded.has(cycle.id))
    .reduce<ZakatTotals>(
      (totals, cycle) => {
        totals.dueMinor += cycle.totalZakatDueMinor;
        totals.paidMinor += cycle.totalPaidMinor;
        totals.remainingMinor += cycle.remainingMinor;
        totals.cycleCount += 1;
        return totals;
      },
      { dueMinor: 0, paidMinor: 0, remainingMinor: 0, cycleCount: 0 },
    );
}

export { isPast };
