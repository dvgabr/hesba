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

  it('finds a bilingual product by its English or Arabic name', () => {
    const products = [
      { name: 'Tomato', nameEn: 'Tomato', nameAr: 'طماطم' },
      { name: 'Rice', nameEn: 'Rice', nameAr: 'أرز' },
    ];
    expect(searchProducts(products, 'tomato').map((product) => product.name)).toEqual(['Tomato']);
    expect(searchProducts(products, 'طماطم').map((product) => product.name)).toEqual(['Tomato']);
    expect(searchProducts(products, 'ارز').map((product) => product.name)).toEqual(['Rice']);
    expect(searchProducts(products, 'TOM').map((product) => product.name)).toEqual(['Tomato']);
  });

  it('finds products through common synonym variants and manual aliases', () => {
    const products = [
      { name: 'Lemon', nameEn: 'Lemon', nameAr: 'ليمون' },
      { name: 'Garlic', nameEn: 'Garlic', nameAr: 'ثوم' },
      { name: 'Protein Powder', synonyms: ['بروتين', 'protein shake'] },
    ];
    expect(searchProducts(products, 'لمون').map((product) => product.name)).toEqual(['Lemon']);
    expect(searchProducts(products, 'توم').map((product) => product.name)).toEqual(['Garlic']);
    expect(searchProducts(products, 'بروتين').map((product) => product.name)).toEqual([
      'Protein Powder',
    ]);
    expect(searchProducts(products, 'protein shake').map((product) => product.name)).toEqual([
      'Protein Powder',
    ]);
  });
});
