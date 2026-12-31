import type { Product } from '@/types';
import {
  favoriteProducts,
  filterProducts,
  findDuplicateProduct,
  productDisplayName,
  suggestProducts,
} from '../productMatching';

function product(overrides: Partial<Product> & Pick<Product, 'id' | 'name'>): Product {
  return {
    id: overrides.id,
    householdId: 'local-household',
    name: overrides.name,
    nameEn: overrides.nameEn,
    nameAr: overrides.nameAr,
    normalizedNames: overrides.normalizedNames ?? [],
    synonyms: overrides.synonyms,
    categoryId: overrides.categoryId ?? 'groceries',
    defaultUnit: overrides.defaultUnit ?? 'piece',
    customUnit: overrides.customUnit,
    createdBy: 'local-user',
    createdAt: 1,
    updatedAt: 1,
    isActive: overrides.isActive ?? true,
    purchaseCount: overrides.purchaseCount ?? 0,
    lastKnownPriceMinor: overrides.lastKnownPriceMinor,
    lastPurchasedAt: overrides.lastPurchasedAt,
    isFavorite: overrides.isFavorite,
  };
}

describe('product catalog matching', () => {
  const products = [
    product({ id: '1', name: 'Rice', normalizedNames: ['rice', 'الارز'], purchaseCount: 8, lastPurchasedAt: 100 }),
    product({ id: '2', name: 'Milk', purchaseCount: 5, lastPurchasedAt: 300 }),
    product({ id: '3', name: 'Tomatoes', categoryId: 'vegetables', purchaseCount: 9, lastPurchasedAt: 200 }),
  ];

  it('reuses products regardless of case or spelling variants', () => {
    expect(findDuplicateProduct(products, 'الأرز')?.id).toBe('1');
    expect(findDuplicateProduct(products, 'RICE')?.id).toBe('1');
    expect(findDuplicateProduct(products, 'Cooking oil')).toBeUndefined();
  });

  it('filters by category and sort order', () => {
    expect(filterProducts(products, '', null, 'name').map((item) => item.id)).toEqual(['2', '1', '3']);
    expect(filterProducts(products, '', 'vegetables', 'name').map((item) => item.id)).toEqual(['3']);
    expect(filterProducts(products, '', null, 'recent').map((item) => item.id)).toEqual(['2', '3', '1']);
  });

  it('matches spelling variants and manual synonyms for duplicates and search', () => {
    const catalog = [
      product({ id: 'lemon', name: 'Lemon', nameEn: 'Lemon', nameAr: 'ليمون' }),
      product({ id: 'protein', name: 'Protein Powder', synonyms: ['بروتين'] }),
    ];
    expect(findDuplicateProduct(catalog, 'لمون')?.id).toBe('lemon');
    expect(findDuplicateProduct(catalog, 'بروتين')?.id).toBe('protein');
    expect(filterProducts(catalog, 'لمون', null, 'name').map((item) => item.id)).toEqual(['lemon']);
    expect(filterProducts(catalog, 'بروتين', null, 'name').map((item) => item.id)).toEqual([
      'protein',
    ]);
  });

  it('uses the single free-text name and frequency suggestions', () => {
    expect(productDisplayName(products[0]!)).toBe('Rice');
    expect(suggestProducts(products).map((item) => item.id)).toEqual(['3', '1', '2']);
    expect(suggestProducts(products, { categoryId: 'groceries' }).map((item) => item.id)).toEqual(['1', '2']);
  });

  it('returns only active favorites and respects the category filter', () => {
    const withFavorites = [
      { ...products[0]!, isFavorite: true },
      { ...products[1]!, isFavorite: true },
      { ...products[2]!, isFavorite: true, isActive: false },
    ];
    expect(favoriteProducts(withFavorites).map((item) => item.id)).toEqual(['2', '1']);
    expect(favoriteProducts(withFavorites, { categoryId: 'groceries' }).map((item) => item.id)).toEqual(['2', '1']);
    expect(favoriteProducts(withFavorites, { categoryId: 'vegetables' })).toEqual([]);
  });
});
