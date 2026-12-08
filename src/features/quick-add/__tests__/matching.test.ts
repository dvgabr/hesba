import { DEFAULT_CATEGORIES, toCategory } from '@/constants/categories';
import type { Category, Product } from '@/types';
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
      categoryId: 'groceries',
      unit: 'bottle',
      unitExplicit: true,
    });
  });

  it('reuses a live category for an explicit mention', () => {
    const categories: Category[] = DEFAULT_CATEGORIES.map((category) =>
      toCategory(category, 'local-household', 0),
    );
    const parsed = parseQuickAdd('٢ كيلو طماطم ب ٥٠ من الخضار');
    const [tomato] = resolveQuickAddEntries(products, parsed.entries, categories);

    expect(tomato).toMatchObject({
      productId: 'seed-tomato',
      categoryId: 'vegetables',
      categoryIsNew: false,
    });
    expect(tomato!.category?.id).toBe('vegetables');  });

  it('marks an unknown explicit category as new for the repository to create', () => {
    const categories: Category[] = DEFAULT_CATEGORIES.map((category) =>
      toCategory(category, 'local-household', 0),
    );
    const parsed = parseQuickAdd('٣ كيلو موز من قسم البحر');
    const [banana] = resolveQuickAddEntries(products, parsed.entries, categories);

    expect(banana).toMatchObject({ categoryIsNew: true });
    expect(banana!.category).toEqual({ name: 'البحر', isNew: true });
  });

  it('resolves a built-in category mention before the category list loads', () => {
    const parsed = parseQuickAdd('٢ كيلو طماطم من الخضار');
    const [tomato] = resolveQuickAddEntries(products, parsed.entries, []);

    expect(tomato).toMatchObject({ categoryId: 'vegetables', categoryIsNew: false });
    expect(tomato!.category?.id).toBe('vegetables');
  });
});
