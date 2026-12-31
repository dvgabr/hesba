import { DEFAULT_CATEGORIES, toCategory } from '@/constants/categories';
import type { Category, Product } from '@/types';
import { parseQuickAdd } from '@/utils/quickAdd';
import {
  resolveQuickAddEntries,
  suggestProductsForText,
  suggestQuickAddProducts,
  suggestionDraft,
} from '../matching';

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

  it('auto-corrects a matched name to the catalogue spelling in the typed script', () => {
    const parsed = parseQuickAdd('Tomoto 2 kg\nطماطم 1 kg\nmilk 1 L');
    const [typo, arabic, casing] = resolveQuickAddEntries(products, parsed.entries);

    expect(typo).toMatchObject({
      productId: 'seed-tomato',
      name: 'Tomato',
      correctedFrom: 'Tomoto',
    });
    expect(arabic).toMatchObject({ productId: 'seed-tomato', name: 'طماطم' });
    expect(arabic?.correctedFrom).toBeUndefined();
    expect(casing).toMatchObject({ productId: 'seed-milk', name: 'Milk' });
    expect(casing?.correctedFrom).toBeUndefined();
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

describe('suggestProductsForText', () => {
  const catalogue: Product[] = [
    ...products,
    {
      id: 'seed-water',
      householdId: 'local-household',
      name: 'مياه',
      nameEn: 'Water',
      nameAr: 'مياه',
      normalizedNames: ['مياه', 'water'],
      categoryId: 'groceries',
      defaultUnit: 'bottle',
      lastKnownPriceMinor: 500,
      createdBy: 'local-user',
      createdAt: 0,
      updatedAt: 0,
      isActive: true,
      purchaseCount: 4,
    },
    {
      id: 'seed-tomato-baladi',
      householdId: 'local-household',
      name: 'طماطم بلدي',
      normalizedNames: ['طماطم بلدي'],
      categoryId: 'vegetables',
      defaultUnit: 'kg',
      createdBy: 'local-user',
      createdAt: 0,
      updatedAt: 0,
      isActive: true,
      purchaseCount: 2,
    },
  ];

  it('folds the Arabic spelling and ranks an exact name first', () => {
    const suggestions = suggestProductsForText(catalogue, 'الطماطم');

    expect(suggestions[0]?.id).toBe('seed-tomato');
  });

  it('carries the last price paid and the default unit', () => {
    const [suggestion] = suggestProductsForText(catalogue, 'ميا');

    expect(suggestion).toMatchObject({ id: 'seed-water', unit: 'bottle', lastPriceMinor: 500 });
  });

  it('says nothing for a single letter', () => {
    expect(suggestProductsForText(catalogue, 'ط')).toEqual([]);
  });

  it('offers spelling corrections and keeps the script that was typed', () => {
    const [typo] = suggestProductsForText(catalogue, 'Tomoto');
    expect(typo).toMatchObject({
      id: 'seed-tomato',
      name: 'Tomato',
      corrected: true,
    });

    const [arabic] = suggestProductsForText(catalogue, 'طماطم');
    expect(arabic).toMatchObject({ id: 'seed-tomato', name: 'طماطم' });
    expect(arabic?.corrected).toBeUndefined();
  });

  it('hides the already chosen product from quick-add suggestions', () => {
    const suggestions = suggestQuickAddProducts(catalogue, 'Tomato');
    expect(suggestions.map((suggestion) => suggestion.id)).not.toContain('seed-tomato');
    expect(suggestQuickAddProducts(catalogue, 'Tomoto')[0]).toMatchObject({
      id: 'seed-tomato',
      name: 'Tomato',
      corrected: true,
    });
  });

  it('keeps the typed quantity when a suggestion is accepted', () => {
    const [entry] = parseQuickAdd('٢ كيلو طماط').entries;
    const draft = suggestionDraft(entry!, {
      id: 'seed-tomato',
      name: 'Tomato',
      unit: 'kg',
      lastPriceMinor: 1500,
    });

    expect(draft).toMatchObject({ name: 'Tomato', quantity: 2, unit: 'kg' });
  });
});
