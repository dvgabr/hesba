import {
  parseQuickAdd,
  removeQuickAddEntry,
  replaceQuickAddEntry,
  serializeQuickAddEntry,
} from '../quickAdd';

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
});
