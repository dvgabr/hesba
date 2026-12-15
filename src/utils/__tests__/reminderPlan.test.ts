import { addDays, planReminders } from '@/utils/reminderPlan';

const base = {
  today: '2026-03-01',
  currency: 'EGP' as const,
  language: 'en' as const,
};

describe('reminder plan', () => {
  it('reminds about a payable still owed on its due date', () => {
    const items = planReminders({
      ...base,
      lists: [],
      dues: [
        {
          id: 'd1',
          person: 'Omar',
          amountMinor: 50_000,
          dueDate: '2026-03-05',
          payments: [{ amountMinor: 10_000 }],
          type: 'payable',
        },
      ],
    });

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: 'due:d1', date: '2026-03-05' });
    expect(items[0]?.body).toContain('Omar');
    expect(items[0]?.body).toContain('400.00');
  });

  it('skips settled dues, receivables, past dates and far-off dates', () => {
    const items = planReminders({
      ...base,
      lists: [],
      dues: [
        {
          id: 'settled',
          person: 'Ali',
          amountMinor: 1000,
          dueDate: '2026-03-04',
          payments: [{ amountMinor: 1000 }],
          type: 'payable',
        },
        {
          id: 'incoming',
          person: 'Sara',
          amountMinor: 1000,
          dueDate: '2026-03-04',
          payments: [],
          type: 'receivable',
        },
        {
          id: 'past',
          person: 'Nour',
          amountMinor: 1000,
          dueDate: '2026-02-20',
          payments: [],
          type: 'payable',
        },
        {
          id: 'far',
          person: 'Hana',
          amountMinor: 1000,
          dueDate: '2028-01-01',
          payments: [],
          type: 'payable',
        },
      ],
    });

    expect(items).toEqual([]);
  });

  it('reminds about a shopping day for an open list only', () => {
    const items = planReminders({
      ...base,
      dues: [],
      lists: [
        { id: 'l1', name: 'Groceries', shoppingDate: '2026-03-02', status: 'active' },
        { id: 'l2', name: 'Eid', shoppingDate: '2026-03-02', status: 'completed' },
        { id: 'l3', name: 'No date', status: 'draft' },
      ],
    });

    expect(items.map((item) => item.id)).toEqual(['list:l1']);
    expect(items[0]?.body).toContain('Groceries');
  });

  it('reminds about the Hawl and a week before it', () => {
    const items = planReminders({
      ...base,
      dues: [],
      lists: [],
      zakatDueDate: '2026-04-10',
    });

    expect(items.map((item) => item.id)).toEqual(['zakat:hawl-soon', 'zakat:hawl']);
    expect(items[0]?.date).toBe('2026-04-03');
    expect(items[1]?.date).toBe('2026-04-10');
  });

  it('skips the week-before reminder when it is already in the past', () => {
    const items = planReminders({
      ...base,
      today: '2026-04-08',
      dues: [],
      lists: [],
      zakatDueDate: '2026-04-10',
    });

    expect(items.map((item) => item.id)).toEqual(['zakat:hawl']);
  });

  it('orders reminders by date and speaks Arabic when asked', () => {
    const items = planReminders({
      ...base,
      language: 'ar',
      lists: [{ id: 'l1', name: 'البقالة', shoppingDate: '2026-03-02', status: 'active' }],
      dues: [
        {
          id: 'd1',
          person: 'عمر',
          amountMinor: 5000,
          dueDate: '2026-03-09',
          payments: [],
          type: 'payable',
        },
      ],
    });

    expect(items.map((item) => item.date)).toEqual(['2026-03-02', '2026-03-09']);
    expect(items[0]?.title).toBe('يوم الشراء');
  });

  it('adds days across a month boundary', () => {
    expect(addDays('2026-02-26', 4)).toBe('2026-03-02');
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  });
});
