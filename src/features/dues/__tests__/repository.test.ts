import {
  createDue,
  deleteDue,
  deleteDuePayment,
  recordDuePayment,
  updateDue,
} from '@/features/dues/repository';
import { readLocalData } from '@/services/local/db';
import { dueSummary } from '@/utils/dues';

const mockStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
    getAllKeys: jest.fn(async () => [...mockStore.keys()]),
    multiRemove: jest.fn(async (keys: string[]) => {
      keys.forEach((key) => mockStore.delete(key));
    }),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStore.set(key, value);
    }),
  },
}));

describe('dues repository', () => {
  beforeEach(() => {
    mockStore.clear();
  });

  it('creates a due, records partial and full payments, then deletes a payment', async () => {
    const dueId = await createDue('local-user', {
      type: 'payable',
      person: 'Landlord',
      amountMinor: 100_000,
      description: 'December rent',
      dueDate: '2026-12-31',
      category: 'debt',
    });

    let data = await readLocalData();
    expect(data.dues.find((due) => due.id === dueId)?.person).toBe('Landlord');

    await recordDuePayment('local-user', dueId, {
      amountMinor: 40_000,
      paidAt: Date.now(),
      note: 'First instalment',
    });

    data = await readLocalData();
    let due = data.dues.find((row) => row.id === dueId)!;
    expect(dueSummary(due).status).toBe('partial');
    expect(dueSummary(due).remainingMinor).toBe(60_000);
    const paymentId = due.payments[0]!.id;

    await recordDuePayment('local-user', dueId, {
      amountMinor: 60_000,
      paidAt: Date.now(),
    });

    data = await readLocalData();
    due = data.dues.find((row) => row.id === dueId)!;
    expect(dueSummary(due).status).toBe('paid');
    expect(due.payments).toHaveLength(2);

    await deleteDuePayment('local-user', dueId, paymentId);
    data = await readLocalData();
    due = data.dues.find((row) => row.id === dueId)!;
    expect(dueSummary(due).status).toBe('partial');
    expect(dueSummary(due).remainingMinor).toBe(40_000);

    await deleteDue(dueId);
    data = await readLocalData();
    expect(data.dues.some((row) => row.id === dueId)).toBe(false);
  });

  it('rejects overpayment and lowering the amount below collected payments', async () => {
    const dueId = await createDue('local-user', {
      type: 'receivable',
      person: 'Friend',
      amountMinor: 50_000,
      category: 'other',
    });

    await expect(
      recordDuePayment('local-user', dueId, { amountMinor: 60_000, paidAt: Date.now() }),
    ).rejects.toBeInstanceOf(Error);

    await recordDuePayment('local-user', dueId, {
      amountMinor: 20_000,
      paidAt: Date.now(),
    });

    await expect(
      updateDue('local-user', dueId, {
        type: 'receivable',
        person: 'Friend',
        amountMinor: 10_000,
        category: 'other',
      }),
    ).rejects.toBeInstanceOf(Error);
  });

  it('validates required fields and the due date', async () => {
    await expect(
      createDue('local-user', {
        type: 'payable',
        person: ' ',
        amountMinor: 100,
        category: 'debt',
      }),
    ).rejects.toBeInstanceOf(Error);

    await expect(
      createDue('local-user', {
        type: 'payable',
        person: 'Shop',
        amountMinor: 100,
        category: 'debt',
        dueDate: '31/12/2026',
      }),
    ).rejects.toBeInstanceOf(Error);
  });
});
