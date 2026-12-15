import { formatMoney } from './money';
import type { CurrencyCode } from '@/types';

/**
 * What the app should remind the owner about, worked out from their own data.
 *
 * Pure on purpose: the same records always produce the same reminders, so the
 * schedule can be tested without a device and resyncing never drifts. Nothing
 * here touches notifications or storage.
 */
export interface ReminderItem {
  /** Stable per thing reminded about, so a resync replaces rather than adds. */
  id: string;
  title: string;
  body: string;
  /** Local `YYYY-MM-DD` the reminder fires on. */
  date: string;
}

export interface ReminderDue {
  id: string;
  person: string;
  amountMinor: number;
  dueDate?: string;
  payments: readonly { amountMinor: number }[];
  type: 'payable' | 'receivable';
}

export interface ReminderList {
  id: string;
  name: string;
  shoppingDate?: string;
  status: string;
}

export interface ReminderPlanInput {
  today: string;
  dues: readonly ReminderDue[];
  lists: readonly ReminderList[];
  /** Next expected Zakat due date from the Hawl schedule, when known. */
  zakatDueDate?: string;
  currency: CurrencyCode;
  language: 'en' | 'ar';
}

const COPY = {
  en: {
    dueTitle: 'A payment is due',
    dueBody: (person: string, amount: string) => `${person}: ${amount} is due today.`,
    listTitle: 'Shopping day',
    listBody: (name: string) => `Today is the day for ${name}.`,
    zakatTitle: 'Zakat is due',
    zakatBody: 'Your Hawl is complete today. Open Zakat to see the amount.',
    zakatSoonTitle: 'Zakat in a week',
    zakatSoonBody: 'Your Hawl completes in seven days.',
  },
  ar: {
    dueTitle: 'دفعة مستحقة النهاردة',
    dueBody: (person: string, amount: string) => `${person}: ${amount} مستحقة النهاردة.`,
    listTitle: 'يوم الشراء',
    listBody: (name: string) => `النهاردة يوم ${name}.`,
    zakatTitle: 'الزكاة مستحقة',
    zakatBody: 'حولك اكتمل النهاردة. افتح الزكاة تشوف المبلغ.',
    zakatSoonTitle: 'الزكاة بعد أسبوع',
    zakatSoonBody: 'حولك بيكتمل بعد سبعة أيام.',
  },
} as const;

/** How far ahead a reminder is worth scheduling. */
const HORIZON_DAYS = 400;
/** The hour the reminder fires, local time. */
export const REMINDER_HOUR = 9;

function toDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

export function addDays(value: string, days: number): string {
  const date = toDate(value);
  if (!date) return value;
  date.setDate(date.getDate() + days);
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function daysBetween(from: string, to: string): number {
  const start = toDate(from);
  const end = toDate(to);
  if (!start || !end) return Number.NaN;
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}

function scheduled(today: string, date: string | undefined): date is string {
  if (!date || !toDate(date)) return false;
  const distance = daysBetween(today, date);
  return distance > 0 && distance <= HORIZON_DAYS;
}

export function planReminders(input: ReminderPlanInput): ReminderItem[] {
  const copy = COPY[input.language];
  const items: ReminderItem[] = [];

  for (const due of input.dues) {
    if (!scheduled(input.today, due.dueDate)) continue;
    const paid = due.payments.reduce((sum, payment) => sum + payment.amountMinor, 0);
    const remaining = due.amountMinor - paid;
    // A settled or over-paid due needs no reminder, and a receivable is money
    // coming in rather than something to act on today.
    if (remaining <= 0 || due.type !== 'payable') continue;
    items.push({
      id: `due:${due.id}`,
      title: copy.dueTitle,
      body: copy.dueBody(due.person, formatMoney(remaining, input.currency)),
      date: due.dueDate,
    });
  }

  for (const list of input.lists) {
    if (list.status !== 'active' && list.status !== 'draft') continue;
    if (!scheduled(input.today, list.shoppingDate)) continue;
    items.push({
      id: `list:${list.id}`,
      title: copy.listTitle,
      body: copy.listBody(list.name),
      date: list.shoppingDate,
    });
  }

  if (scheduled(input.today, input.zakatDueDate)) {
    const weekBefore = addDays(input.zakatDueDate, -7);
    if (scheduled(input.today, weekBefore)) {
      items.push({
        id: 'zakat:hawl-soon',
        title: copy.zakatSoonTitle,
        body: copy.zakatSoonBody,
        date: weekBefore,
      });
    }
    items.push({
      id: 'zakat:hawl',
      title: copy.zakatTitle,
      body: copy.zakatBody,
      date: input.zakatDueDate,
    });
  }

  return items.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
