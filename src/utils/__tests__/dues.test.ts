import type { Due } from '@/types';
import {
  dueSummary,
  duesTotals,
  groupDuesByPerson,
  matchesDueFilters,
  paidMinor,
  payableOutstandingMinor,
  sortDues,
  upcomingPayables,
} from '../dues';

const NOW = new Date('2026-12-04T12:00:00').getTime();
const DAY = 24 * 60 * 60 * 1000;

function due(overrides: Partial<Due> & Pick<Due, 'id' | 'type' | 'person' | 'amountMinor'>): Due {
  return {
    householdId: 'local-household',
    category: 'debt',
    payments: [],
    createdBy: 'local-user',
    updatedBy: 'local-user',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

describe('dues helpers', () => {
  it('sums payments and caps them at the original amount', () => {
    const row = due({
      id: '1',
      type: 'payable',
      person: 'Landlord',
      amountMinor: 100_000,
      payments: [
        { id: 'p1', amountMinor: 30_000, paidAt: NOW - DAY, createdAt: NOW - DAY },
        { id: 'p2', amountMinor: 120_000, paidAt: NOW, createdAt: NOW },
      ],
    });

    expect(paidMinor(row)).toBe(150_000);
    const summary = dueSummary(row, NOW);
    expect(summary.paidMinor).toBe(100_000);
    expect(summary.remainingMinor).toBe(0);
    expect(summary.status).toBe('paid');
  });

  it('reports partial and overdue states independently', () => {
    const row = due({
      id: '1',
      type: 'payable',
      person: 'Shop',
      amountMinor: 100_000,
      dueDate: '2026-12-01',
      payments: [{ id: 'p1', amountMinor: 25_000, paidAt: NOW - DAY, createdAt: NOW - DAY }],
    });

    const summary = dueSummary(row, NOW);
    expect(summary.status).toBe('partial');
    expect(summary.remainingMinor).toBe(75_000);
    expect(summary.isOverdue).toBe(true);

    // A due is not late during its own due date.
    const onTime = dueSummary({ ...row, dueDate: '2026-12-04' }, NOW);
    expect(onTime.isOverdue).toBe(false);
  });

  it('keeps payable and receivable totals separate and nets the outstanding balances', () => {
    const rows = [
      due({ id: '1', type: 'payable', person: 'Landlord', amountMinor: 100_000 }),
      due({ id: '2', type: 'receivable', person: 'Friend', amountMinor: 60_000 }),
      due({
        id: '3',
        type: 'payable',
        person: 'Shop',
        amountMinor: 40_000,
        dueDate: '2026-12-01',
      }),
    ];
    const paid = due({
      id: '4',
      type: 'receivable',
      person: 'Cousin',
      amountMinor: 20_000,
      payments: [{ id: 'p1', amountMinor: 20_000, paidAt: NOW, createdAt: NOW }],
    });

    const totals = duesTotals([...rows, paid], NOW);
    expect(totals.payableTotalMinor).toBe(140_000);
    expect(totals.receivableTotalMinor).toBe(80_000);
    expect(totals.payableOutstandingMinor).toBe(140_000);
    expect(totals.receivableOutstandingMinor).toBe(60_000);
    expect(totals.netMinor).toBe(-80_000);
    expect(totals.openCount).toBe(3);
    expect(totals.overdueCount).toBe(1);
  });

  it('groups person balances case-insensitively', () => {
    const rows = [
      due({ id: '1', type: 'payable', person: 'Ahmed', amountMinor: 50_000 }),
      due({ id: '2', type: 'receivable', person: 'ahmed', amountMinor: 20_000 }),
      due({ id: '3', type: 'receivable', person: 'Mona', amountMinor: 10_000 }),
    ];

    const people = groupDuesByPerson(rows, NOW);
    expect(people).toHaveLength(2);
    const ahmed = people.find((entry) => entry.person.toLowerCase() === 'ahmed');
    expect(ahmed?.payableOutstandingMinor).toBe(50_000);
    expect(ahmed?.receivableOutstandingMinor).toBe(20_000);
    expect(ahmed?.netMinor).toBe(-30_000);
    expect(ahmed?.count).toBe(2);
  });

  it('applies type, category, status and date filters', () => {
    const rows = [
      due({ id: '1', type: 'payable', person: 'A', amountMinor: 1, category: 'debt' }),
      due({
        id: '2',
        type: 'receivable',
        person: 'B',
        amountMinor: 1,
        category: 'installment',
        dueDate: '2026-12-08',
      }),
      due({
        id: '3',
        type: 'receivable',
        person: 'C',
        amountMinor: 1,
        category: 'other',
        dueDate: '2026-12-01',
        payments: [{ id: 'p1', amountMinor: 1, paidAt: NOW, createdAt: NOW }],
      }),
    ];

    const all = { type: 'all' as const, category: 'all' as const, status: 'all' as const, date: 'all' as const };
    expect(rows.filter((row) => matchesDueFilters(row, all, NOW))).toHaveLength(3);
    expect(
      rows.filter((row) => matchesDueFilters(row, { ...all, type: 'receivable' }, NOW)),
    ).toHaveLength(2);
    expect(
      rows.filter((row) => matchesDueFilters(row, { ...all, category: 'installment' }, NOW)),
    ).toHaveLength(1);
    expect(
      rows.filter((row) => matchesDueFilters(row, { ...all, status: 'overdue' }, NOW)),
    ).toHaveLength(0);
    expect(
      rows.filter((row) => matchesDueFilters(row, { ...all, date: 'week' }, NOW)),
    ).toHaveLength(1);
  });

  it('sorts open items before paid ones and by closest deadline', () => {
    const rows = [
      due({ id: 'paid', type: 'payable', person: 'A', amountMinor: 1, dueDate: '2026-12-01', payments: [{ id: 'p', amountMinor: 1, paidAt: NOW, createdAt: NOW }] }),
      due({ id: 'far', type: 'payable', person: 'B', amountMinor: 1, dueDate: '2027-01-01' }),
      due({ id: 'soon', type: 'payable', person: 'C', amountMinor: 1, dueDate: '2026-12-05' }),
      due({ id: 'none', type: 'payable', person: 'D', amountMinor: 1 }),
    ];

    expect(sortDues(rows, NOW).map((row) => row.id)).toEqual(['soon', 'far', 'none', 'paid']);
  });
});

describe('home due widgets', () => {
  it('lists only open payables, nearest deadline first', () => {
    const rows = [
      due({ id: 'income', type: 'receivable', person: 'Employer', amountMinor: 500_000 }),
      due({
        id: 'paid',
        type: 'payable',
        person: 'Paid shop',
        amountMinor: 10_000,
        dueDate: '2026-12-02',
        payments: [{ id: 'p', amountMinor: 10_000, paidAt: NOW, createdAt: NOW }],
      }),
      due({ id: 'far', type: 'payable', person: 'Bank', amountMinor: 30_000, dueDate: '2027-01-01' }),
      due({ id: 'soon', type: 'payable', person: 'Landlord', amountMinor: 20_000, dueDate: '2026-12-06' }),
      due({ id: 'none', type: 'payable', person: 'Family', amountMinor: 5_000 }),
    ];

    const visible = upcomingPayables(rows, NOW);
    expect(visible.map((row) => row.due.id)).toEqual(['soon', 'far', 'none']);
    expect(visible.map((row) => row.summary.isOverdue)).toEqual([false, false, false]);
  });

  it('keeps an overdue payment at the top and respects the limit', () => {
    const rows = [
      due({ id: 'a', type: 'payable', person: 'A', amountMinor: 1_000, dueDate: '2026-12-01' }),
      due({ id: 'b', type: 'payable', person: 'B', amountMinor: 1_000, dueDate: '2026-12-02' }),
      due({ id: 'c', type: 'payable', person: 'C', amountMinor: 1_000, dueDate: '2026-12-03' }),
      due({ id: 'd', type: 'payable', person: 'D', amountMinor: 1_000 }),
    ];

    const visible = upcomingPayables(rows, NOW, 2);
    expect(visible.map((row) => row.due.id)).toEqual(['a', 'b']);
    expect(visible[0]?.summary.isOverdue).toBe(true);
  });

  it('sums every open payable, including partial payments', () => {
    const rows = [
      due({
        id: 'partial',
        type: 'payable',
        person: 'Shop',
        amountMinor: 100_000,
        payments: [{ id: 'p', amountMinor: 25_000, paidAt: NOW, createdAt: NOW }],
      }),
      due({ id: 'open', type: 'payable', person: 'Bank', amountMinor: 50_000 }),
      due({ id: 'done', type: 'payable', person: 'Paid', amountMinor: 10_000, payments: [{ id: 'p2', amountMinor: 10_000, paidAt: NOW, createdAt: NOW }] }),
      due({ id: 'in', type: 'receivable', person: 'Employer', amountMinor: 999_000 }),
    ];

    expect(payableOutstandingMinor(rows, NOW)).toBe(125_000);
  });
});
