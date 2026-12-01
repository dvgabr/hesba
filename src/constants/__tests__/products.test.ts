import { mergeSeedProducts, seedProductId, seedProducts, SEED_PRODUCT_COUNT } from '@/constants/products';
import type { Product } from '@/types';

const now = 1_800_000_000_000;
const householdId = 'local-household';
const uid = 'local-user';

describe('seeded product catalog', () => {
  const seeds = seedProducts(householdId, uid, now);

  it('covers the fruit, vegetable and grocery categories', () => {
    const categories = new Set(seeds.map((product) => product.categoryId));
    expect(categories).toEqual(new Set(['fruits', 'vegetables', 'groceries']));
    expect(seeds).toHaveLength(SEED_PRODUCT_COUNT);
  });

  it('stores English and Arabic names that are both searchable', () => {
    const tomato = seeds.find((product) => product.nameEn === 'Tomato');
    expect(tomato?.nameAr).toBe('طماطم');
    expect(tomato?.categoryId).toBe('vegetables');
    expect(tomato?.normalizedNames).toEqual(expect.arrayContaining(['tomato', 'طماطم']));
  });

  it('uses stable IDs and units', () => {
    expect(seedProductId('Tomato')).toBe('seed-tomato');
    expect(seeds.filter((product) => product.id === seedProductId('Tomato'))).toHaveLength(1);
    expect(seeds.every((product) => product.defaultUnit !== undefined)).toBe(true);
  });

  it('backfills missing seeds without duplicating existing products', () => {
    const existing: Product[] = [{
      id: 'user-tomato',
      householdId,
      name: 'Tomato',
      normalizedNames: ['tomato', 'طماطم'],
      categoryId: 'vegetables',
      defaultUnit: 'kg',
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
      isActive: true,
      purchaseCount: 0,
    }];
    const merged = mergeSeedProducts(existing, now, householdId, uid);
    expect(merged.filter((product) => product.normalizedNames.includes('tomato'))).toHaveLength(1);
    expect(merged).toHaveLength(existing.length + SEED_PRODUCT_COUNT - 1);
  });
});
