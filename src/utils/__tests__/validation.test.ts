import {
  displayNameSchema,
  itemFormSchema,
  listFormSchema,
  moneyInputSchema,
  productFormSchema,
  purchaseFormSchema,
  quantitySchema,
} from '@/utils/validation';

describe('validation schemas', () => {
  it('validates display names', () => {
    expect(displayNameSchema.parse('  Ahmed  ')).toBe('Ahmed');
    expect(displayNameSchema.safeParse('A').success).toBe(false);
  });

  it('validates quantities', () => {
    expect(quantitySchema.parse('2.5')).toBe(2.5);
    expect(quantitySchema.safeParse(0).success).toBe(false);
    expect(quantitySchema.safeParse(Number.POSITIVE_INFINITY).success).toBe(false);
  });

  it('converts money input to minor units', () => {
    expect(moneyInputSchema.parse('12.75')).toBe(1275);
    expect(moneyInputSchema.safeParse('12.755').success).toBe(false);
    expect(moneyInputSchema.safeParse('0').success).toBe(false);
  });

  it('validates list forms and clears blank optional values', () => {
    expect(listFormSchema.parse({
      name: '  Weekly groceries  ',
      description: '',
      shoppingDate: '',
      status: 'active',
    })).toEqual({
      name: 'Weekly groceries',
      description: undefined,
      shoppingDate: undefined,
      status: 'active',
    });
    expect(listFormSchema.safeParse({ name: 'A', status: 'active' }).success).toBe(false);
    expect(listFormSchema.safeParse({ name: 'Groceries', status: 'archived' }).success).toBe(true);
  });

  it('requires a custom unit when unit is other', () => {
    const base = {
      productNameSnapshot: 'Rice',
      quantity: 2,
      unit: 'other',
      categoryId: 'groceries',
    } as const;

    expect(itemFormSchema.safeParse(base).success).toBe(false);
    expect(itemFormSchema.safeParse({ ...base, customUnit: 'Sachet' }).success).toBe(true);

    const productBase = {
      name: 'Rice',
      categoryId: 'groceries',
      defaultUnit: 'other',
    } as const;
    expect(productFormSchema.safeParse(productBase).success).toBe(false);
    expect(productFormSchema.safeParse({ ...productBase, customUnit: 'Sachet' }).success).toBe(true);
  });

  it('validates purchase outcomes and converts prices to minor units', () => {
    expect(purchaseFormSchema.parse({
      outcome: 'purchased',
      quantity: '2',
      totalPrice: '12.75',
      storeName: '',
      notes: '',
    })).toMatchObject({ outcome: 'purchased', quantity: 2, totalPrice: 1275 });

    expect(purchaseFormSchema.safeParse({
      outcome: 'purchased',
      quantity: '2',
      totalPrice: '0',
    }).success).toBe(false);

    expect(purchaseFormSchema.parse({
      outcome: 'unavailable',
      quantity: '0',
      totalPrice: '0',
    })).toMatchObject({ outcome: 'unavailable', quantity: 0, totalPrice: 0 });

    expect(purchaseFormSchema.safeParse({
      outcome: 'unavailable',
      quantity: '0',
      totalPrice: '5',
    }).success).toBe(false);
  });
});
