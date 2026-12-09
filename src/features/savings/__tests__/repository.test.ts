import { dbCount } from '@/test-utils/sqlite';
import {
  createSavingsAsset,
  deleteSavingsAsset,
  updateSavingsAsset,
} from '@/features/savings/repository';
import { readLocalData } from '@/services/local/db';
import { savingsTotals } from '@/utils/savings';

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

describe('savings repository', () => {
  beforeEach(() => {
    mockStore.clear();
  });

  it('records cash, money and gold, derives gold value, then updates and deletes', async () => {
    const cashId = await createSavingsAsset('local-user', {
      kind: 'cash',
      currency: 'EGP',
      name: 'Home cash',
      amountMinor: 250_000,
      place: 'Drawer',
    });
    await createSavingsAsset('local-user', {
      kind: 'money',
      currency: 'USD',
      name: 'Bank account',
      amountMinor: 1_000_000,
      place: 'CIB',
    });
    const goldId = await createSavingsAsset('local-user', {
      kind: 'gold',
      currency: 'EGP',
      name: 'Wedding gold',
      // Deliberately wrong: the repository must derive the real value.
      amountMinor: 999,
      grams: 12.5,
      karat: 21,
      pricePerGramMinor: 450_000,
    });

    let data = await readLocalData();
    const gold = data.savings.find((asset) => asset.id === goldId);
    expect(gold?.amountMinor).toBe(5_625_000);
    expect(gold?.grams).toBe(12.5);
    expect(gold?.karat).toBe(21);

    const totals = savingsTotals(data.savings, 'EGP');
    expect(totals.count).toBe(3);
    expect(totals.primaryCurrency).toBe('EGP');
    expect(totals.byKind.cash).toBe(250_000);
    expect(totals.byKind.gold).toBe(5_625_000);
    // The USD record is kept out of the EGP headline total.
    expect(totals.byKind.money).toBe(0);
    expect(totals.totalMinor).toBe(5_875_000);
    expect(totals.currencies).toEqual([
      { currency: 'EGP', totalMinor: 5_875_000 },
      { currency: 'USD', totalMinor: 1_000_000 },
    ]);
    expect(dbCount('shoppingLists') + dbCount('savings')).toBeGreaterThan(0);

    await updateSavingsAsset(goldId, {
      kind: 'gold',
      currency: 'EGP',
      name: 'Wedding set',
      amountMinor: 0,
      grams: 10,
      karat: 21,
      pricePerGramMinor: 500_000,
    });

    data = await readLocalData();
    const updated = data.savings.find((asset) => asset.id === goldId);
    expect(updated?.name).toBe('Wedding set');
    expect(updated?.amountMinor).toBe(5_000_000);

    await deleteSavingsAsset(cashId);
    data = await readLocalData();
    expect(data.savings.find((asset) => asset.id === cashId)).toBeUndefined();
    expect(data.savings).toHaveLength(2);
  });

  it('rejects records without a positive value', async () => {
    await expect(
      createSavingsAsset('local-user', {
        kind: 'cash',
        currency: 'EGP',
        name: 'Empty wallet',
        amountMinor: 0,
      }),
    ).rejects.toBeInstanceOf(Error);

    await expect(
      createSavingsAsset('local-user', {
        kind: 'gold',
        currency: 'EGP',
        name: 'Unknown weight',
        amountMinor: 100,
        grams: 0,
        karat: 21,
        pricePerGramMinor: 450_000,
      }),
    ).rejects.toBeInstanceOf(Error);
  });
});
