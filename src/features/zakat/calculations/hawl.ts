import type {
  ZakatCycle,
  ZakatCycleStatus,
  ZakatPayment,
  ZakatProfile,
  ZakatSchedule,
} from '@/types';
import {
  addHijriYears,
  daysBetween,
  hawlDueDate,
  isValidDateString,
  nextFixedHijriDate,
} from './calendar';
import { sumPaymentsMinor } from './zakat';

/**
 * Resolves the user's next Zakat date from their scheduling preference.
 *
 * Fixed mode returns the next occurrence of a Hijri month/day. Dynamic mode
 * uses the recorded Hawl start (or the date Nisab was first reached) and adds
 * one complete lunar year. Manual mode uses the dates the user entered. No mode
 * mutates stored dates; the result is a view for the dashboard and the
 * calculation preview.
 */
export function resolveSchedule(profile: ZakatProfile, today: string): ZakatSchedule {
  if (profile.schedulingMode === 'fixed') {
    const month = profile.fixedHijriMonth ?? 9;
    const day = profile.fixedHijriDay ?? 1;
    const next = nextFixedHijriDate(month, day, today);
    return {
      mode: 'fixed',
      startDate: addHijriYears(next.iso, -1),
      dueDate: next.iso,
      fixedDate: next.iso,
      hijriYear: next.hijri.year,
      hijriMonth: next.hijri.month,
      hijriDay: next.hijri.day,
      daysRemaining: daysBetween(today, next.iso),
    };
  }

  if (profile.schedulingMode === 'dynamic') {
    const start = [profile.hawlStartDate, profile.nisabReachedDate].find(
      (value): value is string => isValidDateString(value),
    );
    if (!start) return { mode: 'dynamic' };
    const due = hawlDueDate(start);
    return {
      mode: 'dynamic',
      startDate: start,
      dueDate: due,
      daysRemaining: daysBetween(today, due),
    };
  }

  const start = isValidDateString(profile.hawlStartDate) ? profile.hawlStartDate : undefined;
  const due = isValidDateString(profile.manualDueDate)
    ? profile.manualDueDate
    : start
      ? hawlDueDate(start)
      : undefined;
  return {
    mode: 'manual',
    startDate: start,
    dueDate: due,
    daysRemaining: due ? daysBetween(today, due) : undefined,
  };
}

export interface CycleStatusInput {
  dueDate: string;
  zakatDueMinor: number;
  paidMinor: number;
  startDate?: string;
  today: string;
  archived?: boolean;
}

/** Status is derived, never trusted from stale stored state. */
export function deriveCycleStatus(input: CycleStatusInput): ZakatCycleStatus {
  if (input.archived) return 'archived';
  if (input.zakatDueMinor <= 0) return 'below_nisab';
  if (input.paidMinor >= input.zakatDueMinor) return 'fully_paid';
  if (input.paidMinor > 0) return 'partially_paid';
  const days = isValidDateString(input.dueDate) ? daysBetween(input.today, input.dueDate) : 0;
  if (days <= 0) return 'due';
  const started =
    input.startDate !== undefined &&
    isValidDateString(input.startDate) &&
    daysBetween(input.startDate, input.today) >= 0;
  return started ? 'tracking_hawl' : 'upcoming';
}

/** Applies payment totals and the derived status to a stored cycle for display. */
export function cycleWithPayments(
  cycle: ZakatCycle,
  payments: readonly ZakatPayment[],
  today: string,
): ZakatCycle {
  const paid = Math.min(sumPaymentsMinor(payments, cycle.id), Number.MAX_SAFE_INTEGER);
  return {
    ...cycle,
    totalPaidMinor: paid,
    remainingMinor: Math.max(0, cycle.totalZakatDueMinor - paid),
    status: deriveCycleStatus({
      dueDate: cycle.dueDate,
      zakatDueMinor: cycle.totalZakatDueMinor,
      paidMinor: paid,
      startDate: cycle.startDate,
      today,
      archived: cycle.archivedAt !== undefined,
    }),
  };
}

/** Progress through the Hawl, 0–1; useful for a progress bar. */
export function hawlProgress(startDate: string, dueDate: string, today: string): number {
  if (!isValidDateString(startDate) || !isValidDateString(dueDate)) return 0;
  const total = daysBetween(startDate, dueDate);
  if (total <= 0) return 0;
  const elapsed = daysBetween(startDate, today);
  return Math.min(1, Math.max(0, elapsed / total));
}
