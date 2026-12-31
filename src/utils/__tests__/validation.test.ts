import {
  displayNameSchema,
  itemFormSchema,
  listFormSchema,
  moneyInputSchema,
  productEditFormSchema,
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

describe('product edit form', () => {
  const base = {
    name: 'Rice',
    nameEn: '',
    nameAr: '',
    categoryId: 'groceries',
    defaultUnit: 'kg' as const,
    customUnit: '',
    lastKnownPrice: '',
    isFavorite: false,
  };

  it('accepts every field the product model stores', () => {
    const result = productEditFormSchema.safeParse({
      ...base,
      nameEn: 'Rice',
      nameAr: 'رز',
      lastKnownPrice: '٥٠',
      isFavorite: true,
    });
    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({
      name: 'Rice',
      nameEn: 'Rice',
      nameAr: 'رز',
      categoryId: 'groceries',
      defaultUnit: 'kg',
      // Arabic-Indic digits reach the same minor units as ASCII ones.
      lastKnownPrice: 5000,
      isFavorite: true,
    });
  });

  it('keeps the price optional and drops an empty custom unit', () => {
    const result = productEditFormSchema.safeParse({ ...base, lastKnownPrice: '' });
    expect(result.success).toBe(true);
    expect(result.data?.lastKnownPrice).toBeUndefined();
    expect(result.data?.customUnit).toBeUndefined();
  });

  it('rejects a product with no usable name', () => {
    expect(productEditFormSchema.safeParse({ ...base, name: '' }).success).toBe(false);
    expect(productEditFormSchema.safeParse({ ...base, name: 'R' }).success).toBe(false);
  });

  it('rejects a malformed price', () => {
    expect(productEditFormSchema.safeParse({ ...base, lastKnownPrice: '12.345' }).success).toBe(
      false,
    );
    expect(productEditFormSchema.safeParse({ ...base, lastKnownPrice: 'abc' }).success).toBe(false);
  });
});

describe('product other names', () => {
  const base = {
    name: 'Rice', nameEn: '', nameAr: '', categoryId: 'groceries', defaultUnit: 'kg',
    customUnit: '', lastKnownPrice: '', isFavorite: false,
  };

  it('splits comma/newline-separated synonyms and drops blanks', () => {
    const parsed = productEditFormSchema.parse({ ...base, synonyms: ' رز, توم ،\n ثوم ' });
    expect(parsed.synonyms).toEqual(['رز', 'توم', 'ثوم']);
    expect(productEditFormSchema.parse(base).synonyms).toBeUndefined();
    expect(
      productFormSchema.parse({
        name: 'Garlic',
        categoryId: 'vegetables',
        defaultUnit: 'kg',
        synonyms: 'توم',
      }).synonyms,
    ).toEqual(['توم']);
  });

  it('rejects too many or overlong synonyms', () => {
    const many = Array.from({ length: 21 }, (_, index) => `name-${index}`).join(', ');
    expect(productEditFormSchema.safeParse({ ...base, synonyms: many }).success).toBe(false);
    expect(
      productEditFormSchema.safeParse({ ...base, synonyms: 'x'.repeat(121) }).success,
    ).toBe(false);
  });
});

describe('product notes', () => {
  const base = {
    name: 'Rice', nameEn: '', nameAr: '', categoryId: 'groceries', defaultUnit: 'kg',
    customUnit: '', lastKnownPrice: '', isFavorite: false,
  };

  it('trims a note and turns a blank one into nothing', () => {
    expect(productEditFormSchema.parse({ ...base, notes: '  buy the 5 kg bag  ' }).notes).toBe('buy the 5 kg bag');
    expect(productEditFormSchema.parse({ ...base, notes: '   ' }).notes).toBeUndefined();
    expect(productEditFormSchema.parse(base).notes).toBeUndefined();
  });

  it('refuses a note longer than 400 characters', () => {
    expect(productEditFormSchema.safeParse({ ...base, notes: 'x'.repeat(401) }).success).toBe(false);
  });
});
