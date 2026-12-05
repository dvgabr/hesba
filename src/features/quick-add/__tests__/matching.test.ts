import type { Product } from '@/types';
import { parseQuickAdd } from '@/utils/quickAdd';
import { resolveQuickAddEntries } from '../matching';

const products: Product[] = [
  {
    id: 'seed-tomato',
    householdId: 'local-household',
    name: 'Tomato',
    nameEn: 'Tomato',
    nameAr: 'طماطم',
    normalizedNames: ['tomato', 'طماطم'],
    categoryId: 'vegetables',
    defaultUnit: 'kg',
    createdBy: 'local-user',
    createdAt: 0,
    updatedAt: 0,
    isActive: true,
    purchaseCount: 0,
  },
  {
    id: 'seed-milk',
    householdId: 'local-household',
    name: 'Milk',
    nameEn: 'Milk',
    nameAr: 'لبن',
    normalizedNames: ['milk', 'لبن'],
    categoryId: 'groceries',
    defaultUnit: 'L',
    createdBy: 'local-user',
    createdAt: 0,
    updatedAt: 0,
    isActive: true,
    purchaseCount: 0,
  },
];

describe('resolveQuickAddEntries', () => {
  it('resolves typo, plural and Arabic names to the catalog product', () => {
    const parsed = parseQuickAdd(
      ['I bay 2kg tomoto by 50', '٢ كيلو طماطم ب ٥٠ ج', 'Tomatoes 1 kg'].join('\n'),
    );
    const resolved = resolveQuickAddEntries(products, parsed.entries);

    expect(resolved.map((entry) => entry.productId)).toEqual([
      'seed-tomato',
      'seed-tomato',
      'seed-tomato',
    ]);
    expect(resolved.every((entry) => entry.categoryId === 'vegetables')).toBe(true);
    expect(resolved.every((entry) => entry.unit === 'kg')).toBe(true);
  });

  it('inherits the catalog default unit only when the user typed none', () => {
    const parsed = parseQuickAdd('Milk\nMilk 2 L');
    const [bareMilk, literMilk] = resolveQuickAddEntries(products, parsed.entries);

    expect(bareMilk).toMatchObject({
      productId: 'seed-milk',
      categoryId: 'groceries',
      unit: 'L',
      unitExplicit: false,
    });
    expect(literMilk).toMatchObject({
      productId: 'seed-milk',
      categoryId: 'groceries',
      unit: 'L',
      unitExplicit: true,
    });
  });

  it('keeps the inferred category and typed unit for an unknown product', () => {
    const parsed = parseQuickAdd('Water 2 bottles');
    const [water] = resolveQuickAddEntries(products, parsed.entries);

    expect(water).toMatchObject({
      productId: undefined,
      categoryId: 'bills',
      unit: 'bottle',
      unitExplicit: true,
    });
  });
});
