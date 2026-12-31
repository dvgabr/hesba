import type { LocalData } from '@/services/local/db';
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  backupSummary,
  backupToLocalData,
  buildBackup,
  parseBackup,
} from '@/utils/backup';

const now = new Date('2026-12-01T10:30:00.000Z').getTime();

function data(): LocalData {
  return {
    version: 1,
    categories: [
      {
        id: 'groceries',
        householdId: 'local-household',
        name: 'Groceries',
        nameAr: 'بقالة',
        icon: 'basket',
        color: '#0f766e',
        isActive: true,
        isDefault: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    shoppingLists: [
      {
        id: 'list-1',
        householdId: 'local-household',
        name: 'Weekly',
        status: 'active',
        createdBy: 'local-user',
        createdAt: now,
        updatedAt: now,
        updatedBy: 'local-user',
        itemCount: 1,
        purchasedCount: 0,
        estimatedTotalMinor: 1250,
        actualTotalMinor: 0,
      },
    ],
    items: [],
    products: [],
    purchases: [],
    purchaseIntents: [],
    savings: [
      {
        id: 'saving-1',
        householdId: 'local-household',
        kind: 'gold',
        name: 'Ring',
        currency: 'EGP',
        amountMinor: 500000,
        grams: 5,
        karat: 21,
        createdBy: 'local-user',
        createdAt: now,
        updatedAt: now,
      },
    ],
    dues: [
      {
        id: 'due-1',
        householdId: 'local-household',
        type: 'payable',
        person: 'Landlord',
        amountMinor: 100000,
        category: 'debt',
        payments: [
          { id: 'payment-1', amountMinor: 25000, paidAt: now, createdAt: now },
        ],
        createdBy: 'local-user',
        updatedBy: 'local-user',
        createdAt: now,
        updatedAt: now,
      },
    ],
    zakat: [],
    activityLogs: [],
    seededProducts: true,
  };
}

const preferences = {
  theme: 'dark' as const,
  currency: 'EGP' as const,
  language: 'ar' as const,
  hideAmounts: true,
  liveRates: true,
  appLock: false,
  reminders: false,
  homeShowSavings: true,
  homeShowZakat: false,
  homeShowTrend: true,
  homeShowCategory: false,
  homeShowDues: true,
};

describe('backup', () => {
  it('round-trips the whole database through JSON', () => {
    const payload = buildBackup(data(), { displayName: 'Ahmed', preferences }, now);
    const restored = parseBackup(JSON.stringify(payload));

    expect(restored.format).toBe(BACKUP_FORMAT);
    expect(restored.version).toBe(BACKUP_VERSION);
    expect(restored.profile.displayName).toBe('Ahmed');
    expect(restored.preferences.language).toBe('ar');
    expect(restored.preferences.homeShowZakat).toBe(false);
    expect(restored.data.shoppingLists).toHaveLength(1);
    expect(restored.data.savings[0]?.grams).toBe(5);
    expect(restored.data.dues[0]?.payments).toHaveLength(1);
  });

  it('keeps the dashboard sections visible for backups written before them', () => {
    const payload = buildBackup(data(), { displayName: 'Ahmed', preferences }, now);
    const legacyPreferences: Record<string, unknown> = { ...payload.preferences };
    delete legacyPreferences.homeShowSavings;
    delete legacyPreferences.homeShowZakat;
    delete legacyPreferences.homeShowTrend;
    delete legacyPreferences.homeShowCategory;
    delete legacyPreferences.homeShowDues;

    const restored = parseBackup(JSON.stringify({ ...payload, preferences: legacyPreferences }));

    expect(restored.preferences.homeShowSavings).toBe(true);
    expect(restored.preferences.homeShowZakat).toBe(true);
    expect(restored.preferences.homeShowTrend).toBe(true);
    expect(restored.preferences.homeShowCategory).toBe(true);
    expect(restored.preferences.homeShowDues).toBe(true);
  });

  it('round-trips the dashboard section switches', () => {
    const payload = buildBackup(data(), { displayName: 'Ahmed', preferences }, now);
    const restored = parseBackup(JSON.stringify(payload));

    expect(restored.preferences.homeShowTrend).toBe(true);
    expect(restored.preferences.homeShowCategory).toBe(false);
    expect(restored.preferences.homeShowDues).toBe(true);
  });

  it('normalizes a restored backup without merging the seed catalog', () => {
    const restored = backupToLocalData(
      parseBackup(JSON.stringify(buildBackup(data(), { displayName: 'Ahmed', preferences }, now))),
    );

    expect(restored.products).toEqual([]);
    expect(restored.seededProducts).toBe(true);
    expect(restored.categories).toHaveLength(1);
  });

  it('rejects files that are not backups', () => {
    expect(() => parseBackup('{"hello":"world"}')).toThrow();
    expect(() => parseBackup('not json at all')).toThrow();
  });

  it('rejects a backup from a newer format version', () => {
    const payload = buildBackup(data(), { displayName: 'Ahmed', preferences }, now);

    expect(() => parseBackup(JSON.stringify({ ...payload, version: 99 }))).toThrow();
  });

  it('summarizes what a restore replaces', () => {
    const payload = buildBackup(data(), { displayName: 'Ahmed', preferences }, now);

    expect(backupSummary(payload)).toEqual({
      lists: 1,
      products: 0,
      purchases: 0,
      savings: 1,
      dues: 1,
      zakat: 0,
    });
  });
});

describe('product synonyms in a backup', () => {
  it('round-trips manual product synonyms', () => {
    const source = data();
    source.products = [
      {
        id: 'p1', householdId: 'local-household', name: 'Garlic', normalizedNames: ['garlic'],
        synonyms: ['توم', 'ثوم بلدي'],
        categoryId: 'groceries', defaultUnit: 'kg', createdBy: 'local-user', createdAt: now,
        updatedAt: now, isActive: true, purchaseCount: 0,
      },
    ];
    const backup = buildBackup(source, { displayName: 'Ahmed', preferences }, now);
    const parsed = parseBackup(JSON.stringify(backup));
    expect(backupToLocalData(parsed).products[0]!.synonyms).toEqual(['توم', 'ثوم بلدي']);
  });
});

describe('product notes in a backup', () => {
  it('round-trips a product note', () => {
    const source = data();
    const product = source.products[0] ?? {
      id: 'p1', householdId: 'local-household', name: 'Rice', normalizedNames: ['rice'],
      categoryId: 'groceries', defaultUnit: 'kg' as const, createdBy: 'local-user', createdAt: now,
      updatedAt: now, isActive: true, purchaseCount: 0,
    };
    source.products = [{ ...product, notes: 'buy the 5 kg bag' }];
    const backup = buildBackup(source, {
      displayName: 'Ahmed',
      preferences: {
        theme: 'light',
        currency: 'EGP',
        language: 'en',
        hideAmounts: false,
        liveRates: true,
        appLock: false,
        reminders: false,
        homeShowSavings: true,
        homeShowZakat: true,
        homeShowTrend: true,
        homeShowCategory: true,
        homeShowDues: true,
      },
    });
    const parsed = parseBackup(JSON.stringify(backup));
    expect(backupToLocalData(parsed).products[0]!.notes).toBe('buy the 5 kg bag');
  });
});
