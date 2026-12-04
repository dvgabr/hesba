import {
  displayNameSchema,
  itemFormSchema,
  listFormSchema,
  moneyInputSchema,
  productFormSchema,
  purchaseFormSchema,
  quantitySchema,
  savingsFormSchema,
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

  it('accepts English, Arabic, or both product names', () => {
    const base = {
      name: '',
      nameEn: '',
      nameAr: '',
      categoryId: 'groceries',
      defaultUnit: 'kg',
      customUnit: '',
    } as const;

    expect(productFormSchema.safeParse(base).success).toBe(false);
    expect(productFormSchema.parse({ ...base, nameAr: 'أرز' })).toMatchObject({
      name: undefined,
      nameEn: undefined,
      nameAr: 'أرز',
    });
    expect(productFormSchema.parse({ ...base, nameEn: 'Rice', nameAr: 'أرز' })).toMatchObject({
      nameEn: 'Rice',
      nameAr: 'أرز',
    });
  });

  it('validates purchase outcomes and derives the total from the unit price', () => {
    expect(purchaseFormSchema.parse({
      outcome: 'purchased',
      quantity: '2',
      unitPrice: '12.75',
      storeName: '',
      notes: '',
    })).toMatchObject({ outcome: 'purchased', quantity: 2, unitPrice: 1275, totalPrice: 2550 });

    expect(purchaseFormSchema.parse({
      outcome: 'partially_purchased',
      quantity: '2.5',
      unitPrice: '20',
    })).toMatchObject({ outcome: 'partially_purchased', quantity: 2.5, unitPrice: 2000, totalPrice: 5000 });

    expect(purchaseFormSchema.safeParse({
      outcome: 'purchased',
      quantity: '2',
      unitPrice: '0',
    }).success).toBe(false);

    expect(purchaseFormSchema.parse({
      outcome: 'unavailable',
      quantity: '0',
      unitPrice: '0',
    })).toMatchObject({ outcome: 'unavailable', quantity: 0, unitPrice: 0, totalPrice: 0 });

    expect(purchaseFormSchema.safeParse({
      outcome: 'unavailable',
      quantity: '0',
      unitPrice: '5',
    }).success).toBe(false);
  });

  it('validates savings records and derives gold value from the price per gram', () => {
    expect(savingsFormSchema.parse({
      kind: 'cash',
      currency: 'EGP',
      name: '  Home cash  ',
      amount: '1250.50',
      place: ' Drawer ',
    })).toMatchObject({
      kind: 'cash',
      currency: 'EGP',
      name: 'Home cash',
      amountMinor: 125050,
      place: 'Drawer',
      grams: undefined,
    });

    expect(savingsFormSchema.parse({
      kind: 'gold',
      currency: 'USD',
      name: 'Wedding gold',
      grams: '2.5',
      karat: '21',
      pricePerGram: '4500',
    })).toMatchObject({
      kind: 'gold',
      currency: 'USD',
      grams: 2.5,
      karat: 21,
      pricePerGramMinor: 450000,
      amountMinor: 1125000,
    });

    expect(savingsFormSchema.safeParse({
      kind: 'cash',
      currency: 'EGP',
      name: 'Empty',
      amount: '0',
    }).success).toBe(false);
    expect(savingsFormSchema.safeParse({
      kind: 'gold',
      currency: 'EGP',
      name: 'Gold',
      grams: '0',
      karat: '21',
      pricePerGram: '100',
    }).success).toBe(false);
    expect(savingsFormSchema.safeParse({
      kind: 'gold',
      currency: 'EGP',
      name: 'Gold',
      grams: '1',
      karat: '30',
      pricePerGram: '100',
    }).success).toBe(false);
    expect(savingsFormSchema.safeParse({
      kind: 'cash',
      currency: 'GBP',
      name: 'Pounds',
      amount: '100',
    }).success).toBe(false);
  });
});
