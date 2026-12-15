import { isValidIsoDate } from './dates';
import type { ShoppingList, ShoppingListItem, TemplateItem, TemplateRepeat } from '@/types';

/**
 * Recurring shopping-list templates.
 *
 * A template is a shopping list row marked `isTemplate`, so it is stored and
 * backed up like everything else without a table of its own. These helpers only
 * decide what a template holds and when its next copy is due; creating the list
 * itself is the repository's job.
 */

/** How far ahead a weekly or monthly template is scheduled after a copy. */
const WEEK_DAYS = 7;

function toDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

function toIso(date: Date): string {
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDaysIso(value: string, days: number): string {
  const date = toDate(value);
  if (!date) return value;
  date.setDate(date.getDate() + days);
  return toIso(date);
}

/** Adds calendar months, keeping the day where the month is long enough. */
export function addMonthsIso(value: string, months: number): string {
  const date = toDate(value);
  if (!date) return value;
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + months);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, lastDay));
  return toIso(date);
}

/**
 * The date the next copy of a template is due, counted from the copy just made.
 * `manual` templates have no next date at all.
 */
export function nextTemplateDate(repeat: TemplateRepeat | undefined, fromIso: string): string | undefined {
  if (!isValidIsoDate(fromIso)) return undefined;
  if (repeat === 'weekly') return addDaysIso(fromIso, WEEK_DAYS);
  if (repeat === 'monthly') return addMonthsIso(fromIso, 1);
  return undefined;
}

/** Templates whose next copy is due today or already overdue. */
export function dueTemplates(lists: readonly ShoppingList[], today: string): ShoppingList[] {
  if (!isValidIsoDate(today)) return [];
  return lists.filter(
    (list) =>
      list.isTemplate === true &&
      (list.templateRepeat === 'weekly' || list.templateRepeat === 'monthly') &&
      isValidIsoDate(list.templateNextDate) &&
      list.templateNextDate <= today,
  );
}

/** The saved blueprint for a template: names, amounts and units, never prices. */
export function templateItemsFrom(items: readonly ShoppingListItem[]): TemplateItem[] {
  return items.map((item) => ({
    productName: item.productNameSnapshot,
    quantity: item.quantity,
    unit: item.unit,
    ...(item.customUnit ? { customUnit: item.customUnit } : {}),
    categoryId: item.categoryId,
  }));
}

/** Templates are kept out of every list of lists. */
export function isTemplateList(list: ShoppingList): boolean {
  return list.isTemplate === true;
}
