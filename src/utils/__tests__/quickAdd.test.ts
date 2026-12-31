import {
  parseMultipleQuickAddItems,
  parseQuickAdd,
  removeQuickAddEntry,
  replaceQuickAddEntry,
  serializeQuickAddEntry,
} from '../quickAdd';

function single(input: string) {
  const result = parseQuickAdd(input);
  expect(result.errors).toEqual([]);
  expect(result.entries).toHaveLength(1);
  return result.entries[0]!;
}

describe('parseQuickAdd', () => {
  it('parses an English sentence with a misspelled product and a price', () => {
    const result = parseQuickAdd('I bay 2kg tomoto by 50');

    expect(result.errors).toHaveLength(0);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0]).toMatchObject({
      name: 'Tomoto',
      quantity: 2,
      unit: 'kg',
      totalPriceMinor: 5000,
    });
  });

  it('parses Arabic-Indic digits, an Arabic unit and the Egyptian pound suffix', () => {
    const result = parseQuickAdd('٢ كيلو طماطم ب ٥٠ ج');

    expect(result.errors).toHaveLength(0);
    expect(result.entries[0]).toMatchObject({
      name: 'طماطم',
      quantity: 2,
      unit: 'kg',
      totalPriceMinor: 5000,
      categoryId: 'vegetables',
    });
  });

  it('reads a quantity with a spelled-out unit and a "for" price', () => {
    const result = parseQuickAdd('Milk 2 L for 30');

    expect(result.entries[0]).toMatchObject({
      name: 'Milk',
      quantity: 2,
      unit: 'L',
      totalPriceMinor: 3000,
      categoryId: 'dairy',
    });
  });

  it('treats a trailing bare number as the price', () => {
    const result = parseQuickAdd('3 bottles of water 15');

    expect(result.entries[0]).toMatchObject({
      name: 'Water',
      quantity: 3,
      unit: 'bottle',
      totalPriceMinor: 1500,
    });
  });

  it('accepts a plan entry without any price', () => {
    const result = parseQuickAdd('Tomato 1 kg');

    expect(result.entries[0]).toMatchObject({
      name: 'Tomato',
      quantity: 1,
      unit: 'kg',
      unitExplicit: true,
      categoryId: 'vegetables',
    });
    expect(result.entries[0]?.totalPriceMinor).toBeUndefined();
  });

  it('defaults a bare product name to one piece', () => {
    const result = parseQuickAdd('Bread');

    expect(result.entries[0]).toMatchObject({
      name: 'Bread',
      quantity: 1,
      unit: 'piece',
      unitExplicit: false,
      categoryId: 'bakery',
    });
    expect(result.entries[0]?.totalPriceMinor).toBeUndefined();
  });

  it('parses several lines and separators', () => {
    const result = parseQuickAdd('Milk 2 L for 30\n2 kg rice 80; 3 eggs 20');

    expect(result.errors).toHaveLength(0);
    expect(result.entries.map((entry) => entry.name)).toEqual(['Milk', 'Rice', 'Eggs']);
    expect(result.entries.map((entry) => entry.totalPriceMinor)).toEqual([3000, 8000, 2000]);
  });

  it('normalizes a decimal comma inside a quantity', () => {
    const result = parseQuickAdd('2,5 kg rice 100');

    expect(result.entries[0]).toMatchObject({ name: 'Rice', quantity: 2.5, unit: 'kg' });
    expect(result.entries[0]?.totalPriceMinor).toBe(10000);
  });

  it('reports lines that have no product name', () => {
    const result = parseQuickAdd('ب 50');

    expect(result.entries).toHaveLength(0);
    expect(result.errors).toEqual([{ raw: 'ب 50', reason: 'name' }]);
  });
});

describe('preview editing helpers', () => {
  it('serializes a draft back into a line the parser understands', () => {
    const line = serializeQuickAddEntry({
      name: 'Tomatoes',
      quantity: 2,
      unit: 'kg',
      totalPriceMinor: 5050,
    });

    expect(line).toBe('2 kg Tomatoes 50.5');
    const parsed = parseQuickAdd(line);
    expect(parsed.entries[0]).toMatchObject({
      name: 'Tomatoes',
      quantity: 2,
      unit: 'kg',
      totalPriceMinor: 5050,
    });
  });

  it('writes the unit in the app language and still parses back', () => {
    const line = serializeQuickAddEntry(
      {
        name: 'Tomato',
        quantity: 2,
        unit: 'kg',
        totalPriceMinor: 5000,
      },
      'ar',
    );

    expect(line).toBe('2 كيلو Tomato 50');
    expect(parseQuickAdd(line).entries[0]).toMatchObject({
      name: 'Tomato',
      quantity: 2,
      unit: 'kg',
      totalPriceMinor: 5000,
    });
  });

  it('replaces only the targeted entry and keeps the other lines', () => {
    const text = 'Milk 2 L 30\nBread\n2 kg rice 80';
    const next = replaceQuickAddEntry(text, 1, '3 pack Bread 12');

    expect(parseQuickAdd(next).entries.map((entry) => entry.name)).toEqual([
      'Milk',
      'Bread',
      'Rice',
    ]);
    expect(parseQuickAdd(next).entries[1]).toMatchObject({
      quantity: 3,
      unit: 'pack',
      totalPriceMinor: 1200,
    });
    // Untouched lines keep their original text.
    expect(next).toContain('Milk 2 L 30');
    expect(next).toContain('2 kg rice 80');
  });

  it('removes the targeted entry without touching invalid lines', () => {
    const text = 'Milk 2 L 30\nب 50\nBread';
    const next = removeQuickAddEntry(text, 0);

    const parsed = parseQuickAdd(next);
    expect(parsed.entries.map((entry) => entry.name)).toEqual(['Bread']);
    expect(parsed.errors).toHaveLength(1);
    expect(next).toContain('ب 50');
  });

  it('ignores an out-of-range index', () => {
    const text = 'Milk\nBread';
    expect(removeQuickAddEntry(text, 5)).toBe(text);
  });

  it('serializes notes and categories without losing them on re-parse', () => {
    const line = serializeQuickAddEntry({
      name: 'معطر ملابس',
      note: 'لافندر',
      quantity: 1,
      unit: 'piece',
      totalPriceMinor: 10_000,
      categoryName: 'المنظفات',
    });

    const parsed = single(line);
    expect(parsed).toMatchObject({
      name: 'معطر ملابس',
      note: 'لافندر',
      quantity: 1,
      unit: 'piece',
      totalPriceMinor: 10_000,
      categoryId: 'household',
    });
    expect(parsed.category).toMatchObject({ id: 'household', name: 'المنظفات' });
  });

  it('round-trips a default English category name containing an ampersand', () => {
    const line = serializeQuickAddEntry({
      name: 'Milk',
      quantity: 1,
      unit: 'L',
      categoryName: 'Dairy & Eggs',
    });

    const parsed = single(line);
    expect(parsed.categoryId).toBe('dairy');
    expect(parsed.category).toMatchObject({ id: 'dairy' });
  });

  it('rewrites and removes one item in a conjunction-separated input', () => {    const text = '٢ كيلو طماطم و٣ كيلو بطاطس';

    const replaced = replaceQuickAddEntry(text, 1, '4 kg بطاطس 60');
    expect(parseQuickAdd(replaced).entries.map((entry) => entry.name)).toEqual([
      'طماطم',
      'بطاطس',
    ]);
    expect(parseQuickAdd(replaced).entries[1]).toMatchObject({
      quantity: 4,
      unit: 'kg',
      totalPriceMinor: 6000,
    });

    const removed = removeQuickAddEntry(text, 0);
    expect(parseQuickAdd(removed).entries.map((entry) => entry.name)).toEqual(['بطاطس']);
    expect(parseQuickAdd(removed).entries[0]).toMatchObject({ quantity: 3, unit: 'kg' });
  });
});

describe('advanced quick add parsing', () => {
  it.each([
    [
      'اشتريت ٢ كيلو طماطم ب ٥٠',
      { name: 'طماطم', quantity: 2, unit: 'kg', totalPriceMinor: 5000 },
    ],
    [
      'اشتريت ٢ كيلو بصل',
      { name: 'بصل', quantity: 2, unit: 'kg', totalPriceMinor: undefined },
    ],
    ['٣ كيلو بطاطس', { name: 'بطاطس', quantity: 3, unit: 'kg' }],
    ['٢ لتر زيت ب ١٢٠', { name: 'زيت', quantity: 2, unit: 'L', totalPriceMinor: 12_000 }],
    ['٥ أكياس مكرونة', { name: 'مكرونة', quantity: 5, unit: 'bag' }],
    ['١ علبة لبن', { name: 'لبن', quantity: 1, unit: 'box', categoryId: 'dairy' }],
    [
      '٢ زجاجة مياه ب ٢٠ جنيه',
      { name: 'مياه', quantity: 2, unit: 'bottle', totalPriceMinor: 2000 },
    ],
    ['٤ كيلو سكر', { name: 'سكر', quantity: 4, unit: 'kg' }],
    ['٣٠ بيضة', { name: 'بيضة', quantity: 30, unit: 'piece' }],
  ])('parses pattern A: %s', (input, expected) => {
    expect(single(input)).toMatchObject(expected);
  });

  it.each([
    ['نص كيلو سكر', 0.5],
    ['ربع كيلو جبنة', 0.25],
    ['كيلو ونص فراخ', 1.5],
    ['١٫٥ لتر لبن', 1.5],
    ['2,5 kg rice 100', 2.5],
  ])('normalizes the fraction in %s', (input, quantity) => {
    expect(single(input)).toMatchObject({ quantity });
  });

  it('normalizes Arabic-Indic and Western digits to the same quantity', () => {
    expect(single('٢ كيلو سكر')).toMatchObject({ quantity: 2, unit: 'kg' });
    expect(single('2 كيلو سكر')).toMatchObject({ quantity: 2, unit: 'kg' });
  });

  it.each([
    [
      'جركن معطر ملابس ب ١٠٠ جنيه من المنظفات',
      { name: 'معطر ملابس', unit: 'jar', totalPriceMinor: 10_000 },
      'household',
    ],
    [
      '٢ كيلو طماطم ب ٥٠ من الخضار',
      { name: 'طماطم', quantity: 2, unit: 'kg', totalPriceMinor: 5000 },
      'vegetables',
    ],
    [
      '٣ علب تونة ب ١٢٠ من البقالة',
      { name: 'تونة', quantity: 3, unit: 'box', totalPriceMinor: 12_000 },
      'groceries',
    ],
    ['٢ لتر كلور من المنظفات', { name: 'كلور', quantity: 2, unit: 'L' }, 'household'],
    ['٥ كيلو فراخ من اللحوم', { name: 'فراخ', quantity: 5, unit: 'kg' }, 'meat'],
    ['٥ كيلو فراخ من اللحوم والدواجن', { name: 'فراخ', quantity: 5, unit: 'kg' }, 'meat'],
    ['١ علبة مسكن من الصيدلية', { name: 'مسكن', quantity: 1, unit: 'box' }, 'pharmacy'],
    [
      '٢ زجاجة شامبو من العناية الشخصية',
      { name: 'شامبو', quantity: 2, unit: 'bottle' },
      'personal-care',
    ],
  ])('parses pattern B and assigns its category: %s', (input, expected, categoryId) => {
    const entry = single(input);
    expect(entry).toMatchObject({ ...expected, categoryId });
    expect(entry.name).not.toMatch(/المنظفات|الخضار|البقالة|اللحوم|الصيدلية|العناية الشخصية/);
  });

  it.each([
    ['من الخضار ٢ كيلو طماطم ب ٥٠', 'vegetables'],
    ['المنظفات: جركن معطر ملابس ب ١٠٠', 'household'],
    ['البقالة ٣ أكياس مكرونة', 'groceries'],
    ['الصيدلية: علبة مسكن ب ٤٠', 'pharmacy'],
  ])('parses pattern C (category first): %s', (input, categoryId) => {
    const entry = single(input);
    expect(entry.categoryId).toBe(categoryId);
    expect(entry.category).toBeDefined();
  });

  it('matches English category names', () => {
    const entry = single('2 kg tomatoes from vegetables');
    expect(entry).toMatchObject({ name: 'Tomatoes', quantity: 2, unit: 'kg' });
    expect(entry.category).toMatchObject({ id: 'vegetables' });
  });

  it('marks an explicitly typed unknown category as new without inventing an id', () => {
    const entry = single('٣ كيلو موز من قسم البحر');

    expect(entry).toMatchObject({ name: 'موز', quantity: 3, unit: 'kg' });
    expect(entry.category).toEqual({ name: 'البحر' });
  });

  it.each([
    ['طماطم ٢ كيلو ب ٥٠', { name: 'طماطم', quantity: 2, unit: 'kg', totalPriceMinor: 5000 }],
    ['بصل كيلو ونص', { name: 'بصل', quantity: 1.5, unit: 'kg' }],
    ['زيت ٢ لتر', { name: 'زيت', quantity: 2, unit: 'L' }],
    ['معطر ملابس جركن ب ١٠٠', { name: 'معطر ملابس', unit: 'jar', totalPriceMinor: 10_000 }],
    ['لبن ٣ علب', { name: 'لبن', quantity: 3, unit: 'box' }],
  ])('parses pattern D (product first): %s', (input, expected) => {
    expect(single(input)).toMatchObject(expected);
  });

  it.each([
    ['طماطم ب ٥٠ جنيه', { name: 'طماطم', totalPriceMinor: 5000 }],
    ['كيلو بصل ب ٣٠', { name: 'بصل', quantity: 1, unit: 'kg', totalPriceMinor: 3000 }],
    [
      '٢ كيلو بطاطس بـ ٤٥ جنيه',
      { name: 'بطاطس', quantity: 2, unit: 'kg', totalPriceMinor: 4500 },
    ],
    ['معطر ملابس ١٠٠ جنيه', { name: 'معطر ملابس', totalPriceMinor: 10_000 }],
  ])('parses pattern E (price expressions): %s', (input, expected) => {
    expect(single(input)).toMatchObject(expected);
  });
});

describe('item notes and variants', () => {
  it.each([
    [
      'معطر ملابس (بريحة النظافة) ب ١٠٠ جنيه من المنظفات',
      'معطر ملابس',
      'بريحة النظافة',
      10_000,
      'household',
    ],
    ['شامبو (للشعر الجاف) ب ١٥٠', 'شامبو', 'للشعر الجاف', 15_000, 'personal-care'],
    ['زبادي (لايت) ب ٢٠', 'زبادي', 'لايت', 2000, 'dairy'],
    ['جبنة (قريش قليلة الملح) ب ٦٠', 'جبنة', 'قريش قليلة الملح', 6000, 'dairy'],
    ['عصير (مانجو بدون سكر)', 'عصير', 'مانجو بدون سكر', undefined, 'groceries'],
    ['٢ كيلو تفاح (أحمر) ب ٨٠ من الفواكه', 'تفاح', 'أحمر', 8000, 'fruits'],
    ['٣ علب تونة (قطع) ب ١٢٠ من البقالة', 'تونة', 'قطع', 12_000, 'groceries'],
    ['٢ زجاجة مياه (١.٥ لتر) ب ٢٠', 'مياه', '١.٥ لتر', 2000, 'groceries'],
  ])(
    'extracts the note and keeps the product name clean: %s',
    (input, name, note, totalPriceMinor, categoryId) => {
      expect(single(input)).toMatchObject({ name, note, totalPriceMinor, categoryId });
    },
  );

  it('combines several parenthetical groups into one note', () => {
    const entry = single('معطر ملابس (لافندر) (عبوة كبيرة) ب ١٠٠');
    expect(entry).toMatchObject({
      name: 'معطر ملابس',
      note: 'لافندر · عبوة كبيرة',
      totalPriceMinor: 10_000,
    });
  });

  it('does not treat a parenthetical number as a quantity or price', () => {
    const entry = single('مياه (١.٥ لتر) ب ٢٠');
    expect(entry).toMatchObject({
      name: 'مياه',
      note: '١.٥ لتر',
      quantity: 1,
      totalPriceMinor: 2000,
    });
  });

  it('keeps nested parentheses inside the note', () => {
    const entry = single('معطر ملابس ((عبوة كبيرة)) ب ١٠٠');
    expect(entry).toMatchObject({ name: 'معطر ملابس', note: '(عبوة كبيرة)' });
  });

  it('ignores empty parentheses', () => {
    const entry = single('معطر ملابس () ب ١٠٠');
    expect(entry.name).toBe('معطر ملابس');
    expect(entry.note).toBeUndefined();
  });

  it('never discards an unmatched parenthesis and requests confirmation', () => {
    const entry = single('شامبو (للشعر الجاف');
    expect(entry.name).toContain('(للشعر الجاف');
    expect(entry.warnings).toContain('unmatchedParenthesis');
    expect(entry.requiresConfirmation).toBe(true);
    expect(entry.confidence).toBeLessThan(1);
  });
});

describe('multi-item parsing', () => {
  it('splits items joined by a contextual "و"', () => {
    const result = parseMultipleQuickAddItems('اشتريت شامبو للشعر ب ٢٠٠ و ٢ كيلو بطاطس');

    expect(result.errors).toEqual([]);
    expect(result.items.map((item) => item.name)).toEqual(['شامبو للشعر', 'بطاطس']);
    expect(result.items[0]).toMatchObject({ totalPriceMinor: 20_000 });
    expect(result.items[1]).toMatchObject({ quantity: 2, unit: 'kg' });
  });

  it('splits repeated quantities and units', () => {
    const result = parseMultipleQuickAddItems('٢ كيلو طماطم و٣ كيلو بطاطس');

    expect(result.items.map((item) => [item.name, item.quantity, item.unit])).toEqual([
      ['طماطم', 2, 'kg'],
      ['بطاطس', 3, 'kg'],
    ]);
  });

  it('keeps each note and price on its own item', () => {
    const result = parseMultipleQuickAddItems('شامبو (للشعر الجاف) ب ١٥٠ وصابون ب ٣٠');

    expect(result.items.map((item) => item.name)).toEqual(['شامبو', 'صابون']);
    expect(result.items[0]).toMatchObject({
      note: 'للشعر الجاف',
      totalPriceMinor: 15_000,
    });
    expect(result.items[1]).toMatchObject({ note: undefined, totalPriceMinor: 3000 });
  });

  it('assigns a different category to each item', () => {
    const result = parseMultipleQuickAddItems(
      'جركن معطر ملابس ب ١٠٠ جنيه من المنظفات و٢ كيلو بصل من الخضار',
    );

    expect(result.items.map((item) => [item.name, item.categoryId])).toEqual([
      ['معطر ملابس', 'household'],
      ['بصل', 'vegetables'],
    ]);
  });

  it('handles units with an implied quantity of one', () => {
    const result = parseMultipleQuickAddItems('٣ علب تونة و٢ كيس مكرونة وعلبة صلصة');

    expect(result.items.map((item) => [item.name, item.quantity, item.unit])).toEqual([
      ['تونة', 3, 'box'],
      ['مكرونة', 2, 'bag'],
      ['صلصة', 1, 'box'],
    ]);
  });

  it('splits unit-first items joined by "و"', () => {
    const result = parseMultipleQuickAddItems('كيلو طماطم وكيلو بصل وكيلو بطاطس');

    expect(result.items.map((item) => item.name)).toEqual(['طماطم', 'بصل', 'بطاطس']);
    expect(result.items.every((item) => item.quantity === 1 && item.unit === 'kg')).toBe(true);
  });

  it('splits on Arabic and Latin commas', () => {
    // The catalogue knows لبن, which is what makes the attached "و" a
    // conjunction rather than the first letter of the product name.
    const result = parseMultipleQuickAddItems('اشتريت ٢ كيلو طماطم، و٣ كيلو بطاطس، ولبن ب ٤٠', {
      knownProducts: ['لبن'],
    });

    expect(result.items.map((item) => item.name)).toEqual(['طماطم', 'بطاطس', 'لبن']);
  });

  it('keeps a following line that begins with "و" when it is part of the word', () => {
    const result = parseMultipleQuickAddItems('طماطم\nورق\nوسادة\nورد');

    expect(result.items.map((item) => item.name)).toEqual(['طماطم', 'ورق', 'وسادة', 'ورد']);
  });

  it('does not turn a "و" word into its suffix after a comma', () => {
    const result = parseMultipleQuickAddItems('طماطم، ورق، وجبة');

    expect(result.items.map((item) => item.name)).toEqual(['طماطم', 'ورق', 'وجبة']);
  });

  it('still removes an attached conjunction that introduces a known product', () => {
    const knownProducts = ['طماطم', 'خيار', 'ورق'];
    const result = parseMultipleQuickAddItems('طماطم، وخيار', { knownProducts });

    expect(result.items.map((item) => item.name)).toEqual(['طماطم', 'خيار']);
    // The typed word wins when the catalogue knows it with the "و".
    const withWaw = parseMultipleQuickAddItems('طماطم، وورق', { knownProducts });
    expect(withWaw.items.map((item) => item.name)).toEqual(['طماطم', 'ورق']);
  });

  it('still removes an attached conjunction before a quantity or unit', () => {
    const digits = parseMultipleQuickAddItems('طماطم\nو٢ كيلو بصل');
    expect(digits.items.map((item) => [item.name, item.quantity])).toEqual([
      ['طماطم', 1],
      ['بصل', 2],
    ]);

    const unitFirst = parseMultipleQuickAddItems('طماطم\nوكيلو بصل');
    expect(unitFirst.items.map((item) => item.name)).toEqual(['طماطم', 'بصل']);
  });

  it('splits price-first items', () => {
    const result = parseMultipleQuickAddItems('لبن ب ٤٠ وبيض ب ١٢٠');

    expect(result.items.map((item) => item.name)).toEqual(['لبن', 'بيض']);
    expect(result.items.map((item) => item.totalPriceMinor)).toEqual([4000, 12_000]);
  });

  it('uses a price on the second item as a boundary after a quantity', () => {
    const result = parseMultipleQuickAddItems('٢ كيلو طماطم ولبن ب ٤٠');

    expect(result.items.map((item) => item.name)).toEqual(['طماطم', 'لبن']);
  });

  it.each([
    ['شامبو وبلسم', 'شامبو وبلسم', undefined],
    ['فول وطعمية', 'فول وطعمية', undefined],
    ['زيت وخل', 'زيت وخل', undefined],
    ['معطر ملابس (برائحة الورد والفانيليا)', 'معطر ملابس', 'برائحة الورد والفانيليا'],
  ])('does not split a "و" inside a product name or note: %s', (input, name, note) => {
    const result = parseMultipleQuickAddItems(input);

    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({ name, note });
  });

  it.each(['٢ كيلو', '٢ علبة', '٣ ب ٥٠'])(
    'reports ambiguous input without creating an item: %s',
    (input) => {
      const result = parseMultipleQuickAddItems(input);

      expect(result.items).toEqual([]);
      expect(result.errors).toEqual([{ raw: input, reason: 'name' }]);
      expect(result.requiresConfirmation).toBe(true);
      expect(result.warnings).toContain('missingProduct');
    },
  );

  it('reports high confidence for a clear single item', () => {
    const result = parseMultipleQuickAddItems('٢ كيلو بصل');

    expect(result.confidence).toBe(1);
    expect(result.requiresConfirmation).toBe(false);
    expect(result.warnings).toEqual([]);
    expect(result.originalText).toBe('٢ كيلو بصل');
  });
});


describe('number words typed on the keyboard', () => {
  it.each([
    ['خمسة كيلو رز', 'رز', 5, 'kg'],
    ['كيلوين طماطم', 'طماطم', 2, 'kg'],
    ['تلات علب تونة', 'تونة', 3, 'box'],
    ['تلتمية جنيه لبس', 'لبس', 1, 'piece'],
  ])('reads %s', (input, name, quantity, unit) => {
    const entry = single(input);

    expect(entry).toMatchObject({ name, quantity, unit });
  });

  it('reads a spelled-out price', () => {
    const entry = single('مية وخمسين جنيه زيت');

    expect(entry).toMatchObject({ name: 'زيت', totalPriceMinor: 15_000 });
  });

  it('keeps a word that is both a number and a product', () => {
    const entry = single('كيس ميه ب ٥');

    expect(entry).toMatchObject({ name: 'ميه', quantity: 1, unit: 'bag', totalPriceMinor: 500 });
  });
});

describe('a quantity is never read as a price', () => {
  it('does not invent a price from a second quantity', () => {
    const entry = single('3 علب تونة 2 كيس مكرونة');

    expect(entry.totalPriceMinor).toBeUndefined();
    expect(entry.warnings).toContain('unparsedNumbers');
  });

  it('splits the dictated trip into two items instead of one wrong price', () => {
    const result = parseMultipleQuickAddItems('عايز تلات علب تونة واتنين كيس مكرونة');

    expect(result.items.map((item) => [item.name, item.quantity, item.unit])).toEqual([
      ['تونة', 3, 'box'],
      ['مكرونة', 2, 'bag'],
    ]);
    expect(result.items.every((item) => item.totalPriceMinor === undefined)).toBe(true);
  });
});

describe('Egyptian fractions and categories', () => {
  it('reads "إلا ربع" and "إلا نص"', () => {
    expect(single('كيلو إلا ربع لبن ب ٤٠')).toMatchObject({
      name: 'لبن',
      quantity: 0.75,
      unit: 'kg',
      totalPriceMinor: 4000,
    });
    expect(single('٢ كيلو إلا ربع بطاطس')).toMatchObject({ quantity: 1.75, unit: 'kg' });
    expect(single('كيلو إلا نص سكر')).toMatchObject({ quantity: 0.5, unit: 'kg' });
  });

  it('files cheese by its first word, not by a trailing qualifier', () => {
    expect(single('جبنة رومي ربع كيلو ب ٩٠')).toMatchObject({
      name: 'جبنة رومي',
      categoryId: 'dairy',
    });
    // "رومي" on its own still means turkey.
    expect(single('ديك رومي ١ كيلو')).toMatchObject({ categoryId: 'meat' });
  });

  it('matches a category on a whole word only', () => {
    // "نت" (internet) must not match inside a product name.
    expect(single('زيتون ١ كيلو').categoryId).not.toBe('bills');
    expect(single('نت البيت ب ٣٠٠').categoryId).toBe('bills');
  });
});

describe('splitting with the catalogue', () => {
  const knownProducts = ['طماطم', 'خيار', 'بصل', 'مكرونة', 'تونة'];

  it('splits where a known product follows the conjunction', () => {
    const result = parseMultipleQuickAddItems('٢ كيلو طماطم وخيار', { knownProducts });
    expect(result.items.map((item) => item.name)).toEqual(['طماطم', 'خيار']);

    const three = parseMultipleQuickAddItems('بصل وطماطم وخيار', { knownProducts });
    expect(three.items.map((item) => item.name)).toEqual(['بصل', 'طماطم', 'خيار']);
  });

  it('leaves the sentence alone when the catalogue does not know the words', () => {
    expect(parseMultipleQuickAddItems('٢ كيلو طماطم وخيار').items).toHaveLength(1);
    expect(parseMultipleQuickAddItems('شامبو وبلسم', { knownProducts }).items).toHaveLength(1);
  });

  it('keeps the same segmentation when a preview row is rewritten', () => {
    const text = '٢ كيلو طماطم وخيار';
    const rewritten = replaceQuickAddEntry(text, 1, '3 piece خيار', { knownProducts });

    expect(
      parseMultipleQuickAddItems(rewritten, { knownProducts }).items.map((item) => item.name),
    ).toEqual(['طماطم', 'خيار']);
  });
});
