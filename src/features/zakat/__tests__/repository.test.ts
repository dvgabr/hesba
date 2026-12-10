import type { ZakatState } from '@/types';
import { buildZakatDashboard, lifetimeZakatTotals } from '@/features/zakat/view';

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

/**
 * The local store keeps one cached document per Jest module registry, and the
 * Zakat feature lives in a single row. Resetting modules gives every test an
 * empty store while keeping the AsyncStorage mock in place.
 */
async function setup() {
  jest.resetModules();
  mockStore.clear();
  const sqlite = jest.requireActual<{ __resetAll?: () => void }>('expo-sqlite');
  sqlite.__resetAll?.();
  const repository = jest.requireActual<typeof import('@/features/zakat/repository')>(
    '@/features/zakat/repository',
  );
  const db = jest.requireActual<typeof import('@/services/local/db')>('@/services/local/db');
  return { ...repository, readLocalData: db.readLocalData };
}

function zakat(data: { zakat: ZakatState[] }): ZakatState {
  const state = data.zakat[0];
  if (!state) throw new Error('Zakat state was not created');
  return state;
}

const prices = {
  goldPricePerGramMinor: 500_000,
  silverPricePerGramMinor: 5_000,
};

describe('Zakat repository', () => {
  it('keeps a confirmed cycle immutable and separates payments, corrections and archives', async () => {
    const repo = await setup();
    const uid = 'local-user';

    await repo.updateZakatProfile(uid, {
      schedulingMode: 'manual',
      hawlStartDate: '2026-01-01',
      manualDueDate: '2027-01-01',
      ...prices,
    });

    const assetId = await repo.createZakatAsset(uid, {
      name: 'Savings',
      type: 'cash',
      valueMinor: 10_000_000,
    });
    await repo.createZakatLiability(uid, {
      description: 'Rent',
      type: 'debt',
      totalMinor: 2_000_000,
      dueMinor: 500_000,
    });

    const cycleId = await repo.confirmZakatCycle(uid);
    let data = zakat(await repo.readLocalData());
    let cycle = data.cycles.find((row) => row.id === cycleId)!;

    expect(cycle.eligibleAssetsMinor).toBe(10_000_000);
    expect(cycle.applicableLiabilitiesMinor).toBe(500_000);
    expect(cycle.netZakatableWealthMinor).toBe(9_500_000);
    expect(cycle.totalZakatDueMinor).toBe(237_500);
    expect(cycle.remainingMinor).toBe(237_500);
    expect(cycle.correctionOf).toBeUndefined();
    expect(cycle.assetSnapshot).toHaveLength(1);
    expect(cycle.policySnapshot.nisabStandard).toBe('silver');

    // Editing the asset afterwards must not rewrite the confirmed snapshot.
    await repo.updateZakatAsset(uid, assetId, {
      name: 'Savings',
      type: 'cash',
      valueMinor: 20_000_000,
    });
    data = zakat(await repo.readLocalData());
    cycle = data.cycles.find((row) => row.id === cycleId)!;
    expect(cycle.eligibleAssetsMinor).toBe(10_000_000);
    expect(cycle.totalZakatDueMinor).toBe(237_500);

    // A second cycle for the same due date is refused rather than duplicated.
    await expect(repo.confirmZakatCycle(uid)).rejects.toMatchObject({
      code: 'zakat/duplicate-cycle',
    });

    const firstPayment = await repo.recordZakatPayment(uid, {
      cycleId,
      amountMinor: 100_000,
      paymentMethod: 'cash',
      recipientCategory: 'poor',
    });
    data = zakat(await repo.readLocalData());
    cycle = data.cycles.find((row) => row.id === cycleId)!;
    expect(cycle.totalPaidMinor).toBe(100_000);
    expect(cycle.remainingMinor).toBe(137_500);
    expect(cycle.status).toBe('partially_paid');

    // Overpayment needs explicit confirmation; the default path refuses it.
    await expect(
      repo.recordZakatPayment(uid, {
        cycleId,
        amountMinor: 200_000,
        paymentMethod: 'cash',
      }),
    ).rejects.toMatchObject({ code: 'zakat/overpayment' });

    await repo.recordZakatPayment(
      uid,
      { cycleId, amountMinor: 200_000, paymentMethod: 'bank_transfer' },
      { allowOverpayment: true },
    );
    data = zakat(await repo.readLocalData());
    cycle = data.cycles.find((row) => row.id === cycleId)!;
    expect(cycle.totalPaidMinor).toBe(300_000);
    expect(cycle.remainingMinor).toBe(0);
    expect(cycle.status).toBe('fully_paid');

    // Deleting a payment recalculates the totals from the remaining records.
    await repo.deleteZakatPayment(uid, firstPayment);
    data = zakat(await repo.readLocalData());
    cycle = data.cycles.find((row) => row.id === cycleId)!;
    expect(cycle.totalPaidMinor).toBe(200_000);
    expect(cycle.remainingMinor).toBe(37_500);
    expect(cycle.status).toBe('partially_paid');

    // Correction archives the original and stores a new snapshot from today.
    const correctedId = await repo.correctZakatCycle(uid, cycleId);
    data = zakat(await repo.readLocalData());
    const original = data.cycles.find((row) => row.id === cycleId)!;
    const corrected = data.cycles.find((row) => row.id === correctedId)!;
    expect(original.archivedAt).toBeDefined();
    expect(original.status).toBe('archived');
    expect(corrected.correctionOf).toBe(cycleId);
    expect(corrected.eligibleAssetsMinor).toBe(20_000_000);
    expect(corrected.totalZakatDueMinor).toBe(487_500);
    expect(corrected.totalPaidMinor).toBe(200_000);
    expect(corrected.remainingMinor).toBe(287_500);
    expect(data.payments.every((payment) => payment.cycleId === correctedId)).toBe(true);

    const lifetime = lifetimeZakatTotals(data.cycles);
    expect(lifetime.dueMinor).toBe(487_500);
    expect(lifetime.paidMinor).toBe(200_000);
    expect(lifetime.remainingMinor).toBe(287_500);
    expect(lifetime.cycleCount).toBe(1);

    const dashboard = buildZakatDashboard(data, '2026-12-09');
    expect(dashboard.currentCycle?.id).toBe(correctedId);
    expect(dashboard.totals.remainingMinor).toBe(287_500);

    await expect(
      repo.recordZakatPayment(uid, {
        cycleId,
        amountMinor: 1,
        paymentMethod: 'cash',
      }),
    ).rejects.toMatchObject({ code: 'zakat/archived-cycle' });

    expect(repo.auditFor(data, 'cycle', cycleId).length).toBeGreaterThan(0);
    expect(repo.auditFor(data, 'payment', firstPayment).length).toBeGreaterThan(0);
  });

  it('computes metal values from weight and refuses needed prices only when missing', async () => {
    const repo = await setup();
    const uid = 'local-user';

    await repo.updateZakatProfile(uid, {
      schedulingMode: 'manual',
      hawlStartDate: '2026-01-01',
      manualDueDate: '2027-01-01',
      ...prices,
    });

    await repo.createZakatAsset(uid, {
      name: 'Gold bracelet',
      type: 'gold',
      valueMinor: 0,
      grams: 10,
      karat: 21,
    });
    await repo.createZakatAsset(uid, {
      name: 'Silver',
      type: 'silver',
      valueMinor: 0,
      grams: 100,
      purity: 0.999,
    });

    const state = zakat(await repo.readLocalData());
    expect(state.assets.find((row) => row.name === 'Gold bracelet')?.valueMinor).toBe(4_375_000);
    expect(state.assets.find((row) => row.name === 'Silver')?.valueMinor).toBe(499_500);

    await expect(
      repo.createZakatAsset(uid, {
        name: 'Bad gold',
        type: 'gold',
        valueMinor: 0,
        karat: 24,
      }),
    ).rejects.toMatchObject({ code: 'zakat/invalid' });
  });

  it('rejects a cycle without a schedule, a Nisab price or a valid amount', async () => {
    const repo = await setup();
    const uid = 'local-user';

    await expect(repo.confirmZakatCycle(uid)).rejects.toMatchObject({
      code: 'zakat/no-schedule',
    });

    await repo.updateZakatProfile(uid, {
      schedulingMode: 'manual',
      hawlStartDate: '2026-01-01',
      manualDueDate: '2027-01-01',
    });
    await repo.createZakatAsset(uid, {
      name: 'Savings',
      type: 'cash',
      valueMinor: 10_000_000,
    });

    await expect(repo.confirmZakatCycle(uid)).rejects.toMatchObject({
      code: 'zakat/nisab-price',
    });

    await expect(
      repo.createZakatLiability(uid, {
        description: 'Loan',
        type: 'loan',
        totalMinor: 100,
        dueMinor: 200,
      }),
    ).rejects.toMatchObject({ code: 'zakat/invalid' });
  });

  it('inherits the app currency until the first record locks it', async () => {
    const repo = await setup();
    const { usePreferencesStore } = jest.requireActual<typeof import('@/store/preferences')>(
      '@/store/preferences',
    );
    usePreferencesStore.getState().setCurrency('USD');

    await repo.updateZakatProfile('local-user', {
      schedulingMode: 'manual',
      hawlStartDate: '2026-01-01',
      manualDueDate: '2027-01-01',
      ...prices,
    });
    let data = zakat(await repo.readLocalData());
    expect(data.profile.currency).toBe('USD');

    await repo.createZakatAsset('local-user', {
      name: 'Savings',
      type: 'cash',
      valueMinor: 10_000_000,
    });

    // Changing the app currency later cannot relabel a recorded holding.
    usePreferencesStore.getState().setCurrency('SAR');
    data = zakat(await repo.readLocalData());
    expect(repo.selectZakat(await repo.readLocalData(), 'SAR').profile.currency).toBe('USD');
    expect(data.profile.currency).toBe('USD');
  });

  it('confirms a below-Nisab cycle with no due amount and rejects invalid payments', async () => {
    const repo = await setup();
    const uid = 'local-user';

    await repo.updateZakatProfile(uid, {
      schedulingMode: 'manual',
      hawlStartDate: '2026-01-01',
      manualDueDate: '2027-01-01',
      ...prices,
    });
    await repo.createZakatAsset(uid, {
      name: 'Small savings',
      type: 'cash',
      valueMinor: 1_000_000,
    });

    const cycleId = await repo.confirmZakatCycle(uid);
    const state = zakat(await repo.readLocalData());
    const cycle = state.cycles.find((row) => row.id === cycleId)!;
    expect(cycle.totalZakatDueMinor).toBe(0);
    expect(cycle.remainingMinor).toBe(0);
    expect(cycle.status).toBe('below_nisab');

    await expect(
      repo.recordZakatPayment(uid, {
        cycleId,
        amountMinor: 1_000,
        paymentMethod: 'cash',
      }),
    ).rejects.toMatchObject({ code: 'zakat/overpayment' });

    await expect(
      repo.recordZakatPayment(uid, {
        cycleId,
        amountMinor: 100,
        paymentMethod: 'cash',
      }),
    ).rejects.toMatchObject({ code: 'zakat/overpayment' });

    await expect(
      repo.recordZakatPayment(uid, {
        cycleId: 'missing',
        amountMinor: 100,
        paymentMethod: 'cash',
      }),
    ).rejects.toMatchObject({ code: 'zakat/missing-cycle' });
  });
});
