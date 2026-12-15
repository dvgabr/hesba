import { monthKey } from './dates';
import { toMinor } from './money';
import type { Category, Purchase } from '@/types';

/**
 * Monthly budgets, worked out from the categories and the purchase history.
 *
 * Pure on purpose: the same records and month always give the same rows, so the
 * screen and its tests agree without touching the store.
 */
export interface BudgetRow {
  categoryId: string;
  /** The limit the owner set for this category, in minor units. */
  budgetMinor: number;
  /** What was actually spent in the month, in minor units. */
  spentMinor: number;
  /** Budget minus spend; negative once the budget is passed. */
  remainingMinor: number;
  /** Spend as a share of the budget, capped at 1 for the bar. */
  ratio: number;
  over: boolean;
}

export interface BudgetTotals {
  budgetMinor: number;
  spentMinor: number;
  over: boolean;
}

function spentByCategory(purchases: readonly Purchase[], key: string): Map<string, number> {
  const totals = new Map<string, number>();
  for (const purchase of purchases) {
    if (monthKey(purchase.purchasedAt) !== key) continue;
    totals.set(purchase.categoryId, (totals.get(purchase.categoryId) ?? 0) + purchase.totalPriceMinor);
  }
  return totals;
}

/**
 * One row per category that has a budget. Categories without one stay out
 * entirely: a budget nobody set is not a zero budget.
 */
export function budgetRows(
  categories: readonly Category[],
  purchases: readonly Purchase[],
  key: string,
): BudgetRow[] {
  const spent = spentByCategory(purchases, key);
  return categories
    .filter((category) => category.isActive && (category.monthlyBudgetMinor ?? 0) > 0)
    .map((category) => {
      const budgetMinor = category.monthlyBudgetMinor ?? 0;
      const spentMinor = spent.get(category.id) ?? 0;
      const remainingMinor = budgetMinor - spentMinor;
      return {
        categoryId: category.id,
        budgetMinor,
        spentMinor,
        remainingMinor,
        ratio: Math.min(1, spentMinor / budgetMinor),
        over: remainingMinor < 0,
      };
    })
    .sort((a, b) => b.spentMinor - a.spentMinor);
}

export function budgetTotals(rows: readonly BudgetRow[]): BudgetTotals {
  const budgetMinor = rows.reduce((sum, row) => sum + row.budgetMinor, 0);
  const spentMinor = rows.reduce((sum, row) => sum + row.spentMinor, 0);
  return { budgetMinor, spentMinor, over: spentMinor > budgetMinor };
}

/**
 * Turns typed text into a budget, or `undefined` when it is not a usable amount.
 * An empty field clears the budget rather than setting it to zero.
 */
export function parseBudgetInput(text: string): number | null | undefined {
  const trimmed = text.trim();
  if (!trimmed) return null;
  try {
    const minor = toMinor(trimmed);
    return minor > 0 ? minor : null;
  } catch {
    return undefined;
  }
}
