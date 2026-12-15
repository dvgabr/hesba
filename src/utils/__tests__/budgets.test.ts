import { budgetRows, budgetTotals, parseBudgetInput } from '@/utils/budgets';
import type { Category, Purchase } from '@/types';

const category = (id: string, budget?: number): Category => ({
  id,
  householdId: 'local-household',
  name: id,
  icon: 'basket',
  color: '#187A5B',
  isActive: true,
  isDefault: false,
  ...(budget === undefined ? {} : { monthlyBudgetMinor: budget }),
  createdAt: 0,
  updatedAt: 0,
});

const purchase = (categoryId: string, totalPriceMinor: number, when: string): Purchase => ({
  id: `${categoryId}-${when}-${totalPriceMinor}`,
  householdId: 'local-household',
  operationId: 'op',
  productNameSnapshot: 'x',
  quantity: 1,
  unit: 'piece',
  totalPriceMinor,
  purchasedAt: new Date(`${when}T12:00:00`).getTime(),
  purchasedBy: 'local-user',
  categoryId,
});

describe('budgets', () => {
  it('keeps only categories that have a budget', () => {
    const rows = budgetRows([category('food', 100_000), category('fun')], [], '2026-03');
    expect(rows.map((row) => row.categoryId)).toEqual(['food']);
    expect(rows[0]?.budgetMinor).toBe(100_000);
  });

  it('counts this month only', () => {
    const rows = budgetRows(
      [category('food', 100_000)],
      [
        purchase('food', 30_000, '2026-03-02'),
        purchase('food', 10_000, '2026-03-28'),
        purchase('food', 90_000, '2026-02-28'),
      ],
      '2026-03',
    );
    expect(rows[0]?.spentMinor).toBe(40_000);
    expect(rows[0]?.remainingMinor).toBe(60_000);
    expect(rows[0]?.over).toBe(false);
    expect(rows[0]?.ratio).toBeCloseTo(0.4);
  });

  it('marks a category as over budget and caps the bar', () => {
    const rows = budgetRows([category('food', 10_000)], [purchase('food', 15_000, '2026-03-05')], '2026-03');
    expect(rows[0]?.over).toBe(true);
    expect(rows[0]?.remainingMinor).toBe(-5_000);
    expect(rows[0]?.ratio).toBe(1);
  });

  it('sorts the biggest spender first and totals the rows', () => {
    const rows = budgetRows(
      [category('food', 100_000), category('fun', 50_000)],
      [purchase('food', 20_000, '2026-03-02'), purchase('fun', 45_000, '2026-03-03')],
      '2026-03',
    );
    expect(rows.map((row) => row.categoryId)).toEqual(['fun', 'food']);
    expect(budgetTotals(rows)).toEqual({ budgetMinor: 150_000, spentMinor: 65_000, over: false });
  });

  it('reads typed amounts and clears on an empty field', () => {
    expect(parseBudgetInput('1200')).toBe(120_000);
    expect(parseBudgetInput(' 150.50 ')).toBe(15_050);
    expect(parseBudgetInput('')).toBeNull();
    expect(parseBudgetInput('0')).toBeNull();
    expect(parseBudgetInput('abc')).toBeUndefined();
  });
});
