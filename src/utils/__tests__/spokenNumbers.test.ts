import { parseQuickAdd } from '../quickAdd';
import { spokenNumbersToDigits } from '../spokenNumbers';

describe('spokenNumbersToDigits', () => {
  it('converts simple and composed English numbers', () => {
    expect(spokenNumbersToDigits('I bought two kilos of tomatoes for fifty')).toBe(
      'I bought 2 kilos of tomatoes for 50',
    );
    expect(spokenNumbersToDigits('twenty five')).toBe('25');
    expect(spokenNumbersToDigits('three hundred and five')).toBe('305');
    expect(spokenNumbersToDigits('two thousand five hundred')).toBe('2500');
  });

  it('converts Egyptian Arabic numbers with connectors', () => {
    expect(spokenNumbersToDigits('خمسة وعشرين')).toBe('25');
    expect(spokenNumbersToDigits('مية وخمسين')).toBe('150');
    expect(spokenNumbersToDigits('ألفين وخمسمائة')).toBe('2500');
    expect(spokenNumbersToDigits('خمسون جنيه')).toBe('50 جنيه');
  });

  it('turns Arabic dual unit words into a quantity and a unit', () => {
    expect(spokenNumbersToDigits('كيلوين طماطم بخمسين جنيه')).toBe(
      '2 كيلو طماطم 50 جنيه',
    );
    expect(spokenNumbersToDigits('لترين لبن')).toBe('2 لتر لبن');
  });

  it('leaves text without number words untouched', () => {
    expect(spokenNumbersToDigits('Tomato 2 kg')).toBe('Tomato 2 kg');
    expect(spokenNumbersToDigits('طماطم ب ٥٠ ج')).toBe('طماطم ب ٥٠ ج');
    expect(spokenNumbersToDigits('2.5 kg')).toBe('2.5 kg');
  });
});

describe('voice transcript through the quick add parser', () => {
  it('parses a dictated English purchase', () => {
    const text = spokenNumbersToDigits('I bought two kilos of tomatoes for fifty');
    const [entry] = parseQuickAdd(text).entries;

    expect(entry).toMatchObject({
      name: 'Tomatoes',
      quantity: 2,
      unit: 'kg',
      totalPriceMinor: 5000,
    });
  });

  it('parses a dictated Arabic purchase', () => {
    const text = spokenNumbersToDigits('طماطم كيلوين بخمسين جنيه');
    const [entry] = parseQuickAdd(text).entries;

    expect(entry).toMatchObject({
      name: 'طماطم',
      quantity: 2,
      unit: 'kg',
      totalPriceMinor: 5000,
    });
  });
});

describe('spokenNumbersToDigits, Egyptian forms and conjunctions', () => {
  it('reads the Egyptian hundreds', () => {
    expect(spokenNumbersToDigits('تلتمية جنيه')).toBe('300 جنيه');
    expect(spokenNumbersToDigits('خمسمية')).toBe('500');
    expect(spokenNumbersToDigits('اربعمية وخمسين')).toBe('450');
  });

  it('keeps the conjunction so the next item is still a boundary', () => {
    expect(spokenNumbersToDigits('عايز تلات علب تونة واتنين كيس مكرونة')).toBe(
      'عايز 3 علب تونة و 2 كيس مكرونة',
    );
    expect(spokenNumbersToDigits('مية وخمسين وصابون بتلاتين')).toBe('150 وصابون 30');
  });

  it('keeps the conjunction before a dual', () => {
    expect(spokenNumbersToDigits('كيلو طماطم وكيلوين بصل')).toBe('كيلو طماطم و 2 كيلو بصل');
  });

  it('only converts a number word that something anchors it, when asked', () => {
    const typed = (value: string) =>
      spokenNumbersToDigits(value, {
        anchor: ({ before, after, words }) =>
          (after !== null && ['كيلو', 'جنيه', 'علب', 'كيس'].includes(after)) ||
          (before !== null && ['ب', 'بسعر'].includes(before)) ||
          words.length > 1,
      });

    expect(typed('خمسة كيلو رز')).toBe('5 كيلو رز');
    expect(typed('مية وخمسين جنيه زيت')).toBe('150 جنيه زيت');
    // "ميه" is also the word for water: on its own it stays a word.
    expect(typed('كيس ميه ب ٥')).toBe('كيس ميه ب ٥');
  });
});
