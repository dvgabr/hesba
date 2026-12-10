import type { Due, DueCategory, DueType } from '@/types';
import { compareText } from '@/utils/search';

export type DueStatus = 'unpaid' | 'partial' | 'paid';
export type DueStatusFilter = DueStatus | 'all' | 'overdue';
export type DueTypeFilter = DueType | 'all';
export type DueCategoryFilter = DueCategory | 'all';
export type DueDateFilter = 'all' | 'overdue' | 'week';

export interface DueSummary {
  paidMinor: number;
  remainingMinor: number;
  status: DueStatus;
  isOverdue: boolean;
}

export interface DueTotals {
  payableTotalMinor: number;
  receivableTotalMinor: number;
  payableOutstandingMinor: number;
  receivableOutstandingMinor: number;
  netMinor: number;
  count: number;
  openCount: number;
  overdueCount: number;
}

export interface PersonDueSummary {
  person: string;
  payableOutstandingMinor: number;
  receivableOutstandingMinor: number;
  netMinor: number;
  count: number;
  dues: Due[];
}

export interface DueFilters {
  type: DueTypeFilter;
  category: DueCategoryFilter;
  status: DueStatusFilter;
  date: DueDateFilter;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function safeMinor(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function paidMinor(due: Due): number {
  return (due.payments ?? []).reduce((total, payment) => total + safeMinor(payment.amountMinor), 0);
}

/** Deadline timestamps are end-of-day so a due is not late during its due date. */
export function dueDateTime(dueDate: string | undefined): number | undefined {
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return undefined;
  const timestamp = new Date(`${dueDate}T23:59:59.999`).getTime();
  return Number.isFinite(timestamp) ? timestamp : undefined;
}

export function dueSummary(due: Due, now = Date.now()): DueSummary {
  const paid = Math.min(paidMinor(due), safeMinor(due.amountMinor));
  const remaining = Math.max(0, safeMinor(due.amountMinor) - paid);
  const status: DueStatus = remaining === 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid';
  const deadline = dueDateTime(due.dueDate);
  return {
    paidMinor: paid,
    remainingMinor: remaining,
    status,
    isOverdue: status !== 'paid' && deadline !== undefined && deadline < now,
  };
}

export function duesTotals(dues: readonly Due[], now = Date.now()): DueTotals {
  const totals: DueTotals = {
    payableTotalMinor: 0,
    receivableTotalMinor: 0,
    payableOutstandingMinor: 0,
    receivableOutstandingMinor: 0,
    netMinor: 0,
    count: dues.length,
    openCount: 0,
    overdueCount: 0,
  };

  for (const due of dues) {
    const summary = dueSummary(due, now);
    const amount = safeMinor(due.amountMinor);
    if (due.type === 'payable') {
      totals.payableTotalMinor += amount;
      totals.payableOutstandingMinor += summary.remainingMinor;
    } else {
      totals.receivableTotalMinor += amount;
      totals.receivableOutstandingMinor += summary.remainingMinor;
    }
    if (summary.status !== 'paid') totals.openCount += 1;
    if (summary.isOverdue) totals.overdueCount += 1;
  }

  totals.netMinor = totals.receivableOutstandingMinor - totals.payableOutstandingMinor;
  return totals;
}

/** Open items first, then closest deadline, then newest update. */
export function sortDues(dues: readonly Due[], now = Date.now()): Due[] {
  return [...dues].sort((a, b) => {
    const aSummary = dueSummary(a, now);
    const bSummary = dueSummary(b, now);
    const aOpen = aSummary.status === 'paid' ? 1 : 0;
    const bOpen = bSummary.status === 'paid' ? 1 : 0;
    if (aOpen !== bOpen) return aOpen - bOpen;

    const aDate = dueDateTime(a.dueDate) ?? Number.MAX_SAFE_INTEGER;
    const bDate = dueDateTime(b.dueDate) ?? Number.MAX_SAFE_INTEGER;
    if (aDate !== bDate) return aDate - bDate;
    return b.updatedAt - a.updatedAt;
  });
}

export function matchesDueFilters(due: Due, filters: DueFilters, now = Date.now()): boolean {
  if (filters.type !== 'all' && due.type !== filters.type) return false;
  if (filters.category !== 'all' && due.category !== filters.category) return false;

  const summary = dueSummary(due, now);
  if (filters.status === 'overdue') {
    if (!summary.isOverdue) return false;
  } else if (filters.status !== 'all' && summary.status !== filters.status) {
    return false;
  }

  const deadline = dueDateTime(due.dueDate);
  if (filters.date === 'overdue') {
    if (deadline === undefined || deadline >= now || summary.status === 'paid') return false;
  } else if (filters.date === 'week') {
    if (deadline === undefined || deadline < now || deadline > now + 7 * DAY_MS) return false;
  }

  return true;
}

/** Groups filtered records by person and shows the outstanding balance per person. */export function groupDuesByPerson(dues: readonly Due[], now = Date.now()): PersonDueSummary[] {
  const groups = new Map<string, PersonDueSummary>();

  for (const due of dues) {
    const key = due.person.trim().toLocaleLowerCase() || due.person.trim();
    const summary = dueSummary(due, now);
    const group = groups.get(key) ?? {
      person: due.person.trim(),
      payableOutstandingMinor: 0,
      receivableOutstandingMinor: 0,
      netMinor: 0,
      count: 0,
      dues: [],
    };
    if (due.type === 'payable') {
      group.payableOutstandingMinor += summary.remainingMinor;
    } else {
      group.receivableOutstandingMinor += summary.remainingMinor;
    }
    group.netMinor = group.receivableOutstandingMinor - group.payableOutstandingMinor;
    group.count += 1;
    group.dues.push(due);
    groups.set(key, group);
  }

  return [...groups.values()].sort((a, b) => {
    if (Math.abs(b.netMinor) !== Math.abs(a.netMinor)) {
      return Math.abs(b.netMinor) - Math.abs(a.netMinor);
    }
    return compareText(a.person, b.person);
  });
}

export interface OpenDue {
  due: Due;
  summary: DueSummary;
}

/**
 * Money the household still has to pay, nearest deadline first.
 *
 * The home widget shows only payables: receivables are money coming in, and a
 * dashboard "upcoming payments" list should not mix the two directions. Undated
 * dues come last, because they cannot be "upcoming".
 */
export function upcomingPayables(
  dues: readonly Due[],
  now = Date.now(),
  limit = 3,
): OpenDue[] {
  return dues
    .filter((due) => due.type === 'payable')
    .map((due) => ({ due, summary: dueSummary(due, now) }))
    .filter((row) => row.summary.remainingMinor > 0)
    .sort((a, b) => {
      const left = dueDateTime(a.due.dueDate) ?? Number.POSITIVE_INFINITY;
      const right = dueDateTime(b.due.dueDate) ?? Number.POSITIVE_INFINITY;
      if (left !== right) return left - right;
      return compareText(a.due.person, b.due.person);
    })
    .slice(0, limit);
}

/** Outstanding across every open payable, independent of the widget's limit. */
export function payableOutstandingMinor(dues: readonly Due[], now = Date.now()): number {
  return dues
    .filter((due) => due.type === 'payable')
    .reduce((total, due) => total + dueSummary(due, now).remainingMinor, 0);
}
