import { matchesQuery, normalizeText, searchProducts } from '@/utils/search';

describe('free-text product search', () => {
  it('normalizes spelling variants and diacritics in one text field', () => {
    expect(normalizeText('الأرز')).toBe('الارز');
    expect(normalizeText('مَilk')).toBe('مilk');
  });

  it('matches case-insensitively', () => {
    expect(matchesQuery(['rice', 'الارز'], 'RICE')).toBe(true);
    expect(matchesQuery(['rice', 'الارز'], 'الأرز')).toBe(true);
    expect(matchesQuery(['rice', 'الارز'], 'sugar')).toBe(false);
  });

  it('searches a product list', () => {
    const products = [{ name: 'Milk' }, { name: 'Rice' }, { name: 'الأرز' }];
    expect(searchProducts(products, 'MILK')).toHaveLength(1);
    expect(searchProducts(products, 'الأرز')).toHaveLength(1);
    expect(searchProducts(products, '')).toHaveLength(3);
  });
});
