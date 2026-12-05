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
