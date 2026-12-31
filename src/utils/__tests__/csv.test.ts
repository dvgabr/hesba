import type { LocalData } from '@/services/local/db';
import { buildAllDataCsv } from '@/utils/csv';

const now = new Date('2026-12-01T10:30:00.000Z').getTime();

function emptyData(): LocalData {
  return {
    version: 1,
    categories: [],
    shoppingLists: [],
    items: [],
    products: [],
    purchases: [],
    purchaseIntents: [],
    savings: [],
    dues: [],
    zakat: [],
    activityLogs: [],
  };
}

describe('buildAllDataCsv', () => {
  it('includes every local entity section', () => {
    const csv = buildAllDataCsv(emptyData(), 'Ahmed', now);

    expect(csv.startsWith('\ufeff')).toBe(true);
    expect(csv).toContain('# profile');
    expect(csv).toContain('# shoppingLists');
    expect(csv).toContain('# shoppingListItems');
    expect(csv).toContain('# products');
    expect(csv).toContain('# purchases');
    expect(csv).toContain('# purchaseIntents');
    expect(csv).toContain('# savings');
    expect(csv).toContain('# dues');
    expect(csv).toContain('# duePayments');
    expect(csv).toContain('# categories');
    expect(csv).toContain('# activityLog');
  });

  it('serializes records, escapes quotes and converts minor units', () => {
    const data = emptyData();
    data.shoppingLists.push({
      id: 'list-1',
      householdId: 'local-household',
      name: 'Weekly "Groceries"',
      status: 'active',
      createdBy: 'local-user',
      createdAt: now,
      updatedAt: now,
      updatedBy: 'local-user',
      itemCount: 1,
      purchasedCount: 0,
      estimatedTotalMinor: 1250,
      actualTotalMinor: 0,
    });
    data.items.push({
      id: 'item-1',
      householdId: 'local-household',
      listId: 'list-1',
      productNameSnapshot: 'Rice',
      quantity: 2,
      unit: 'kg',
      categoryId: 'groceries',
      status: 'pending',
      addedBy: 'local-user',
      addedAt: now,
      updatedAt: now,
      updatedBy: 'local-user',
    });

    const csv = buildAllDataCsv(data, 'Ahmed', now);

    expect(csv).toContain('"Weekly ""Groceries"""');
    expect(csv).toContain('"12.50"');
    expect(csv).toContain('"Rice"');
    // Local wall clock with its offset, not UTC, so a month never shifts.
    expect(csv).toMatch(/"2026-12-01 \d{2}:\d{2} [+-]\d{2}:\d{2}"/);
  });

  it('includes preferences and the audit fields of every record', () => {
    const data = emptyData();
    data.shoppingLists.push({
      id: 'list-1',
      householdId: 'local-household',
      name: 'Weekly',
      status: 'active',
      createdBy: 'local-user',
      createdAt: now,
      updatedAt: now,
      updatedBy: 'local-user',
      itemCount: 0,
      purchasedCount: 0,
      estimatedTotalMinor: 0,
      actualTotalMinor: 0,
    });

    const csv = buildAllDataCsv(data, 'Ahmed', now, {
      theme: 'dark',
      currency: 'EGP',
      language: 'ar',
      hideAmounts: true,
      liveRates: true,
      appLock: false,
      reminders: false,
      homeShowSavings: true,
      homeShowZakat: true,
      homeShowTrend: true,
      homeShowCategory: true,
      homeShowDues: true,
    });

    expect(csv).toContain('# preferences');
    expect(csv).toContain('"dark","EGP","ar","true","true"');
    expect(csv).toContain('"local-household"');
  });

  it('exports manual product synonyms with the product row', () => {
    const data = emptyData();
    data.products.push({
      id: 'product-synonyms',
      householdId: 'local-household',
      name: 'Garlic',
      normalizedNames: ['garlic'],
      synonyms: ['توم', 'ثوم بلدي'],
      categoryId: 'vegetables',
      defaultUnit: 'kg',
      createdBy: 'local-user',
      createdAt: now,
      updatedAt: now,
      isActive: true,
      purchaseCount: 0,
    });

    const csv = buildAllDataCsv(data, 'Ahmed', now);
    expect(csv).toContain('توم|ثوم بلدي');
  });

  it('neutralises a name a spreadsheet would run as a formula', () => {
    const data = emptyData();
    data.products.push({
      id: 'product-1',
      householdId: 'local-household',
      name: '=HYPERLINK("http://evil","click")',
      normalizedNames: ['hyperlink'],
      categoryId: 'groceries',
      defaultUnit: 'piece',
      createdBy: 'local-user',
      createdAt: now,
      updatedAt: now,
      isActive: true,
      purchaseCount: 0,
    });

    const csv = buildAllDataCsv(data, 'Ahmed', now);
    expect(csv).toContain(`"'=HYPERLINK`);
    expect(csv).not.toContain(',"=HYPERLINK');
  });
});
