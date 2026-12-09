import {
  MONEY_TEXT,
  QUANTITY_TEXT,
  normalizeNumericInput,
  parseMoneyInput,
  parseQuantityInput,
} from '../input';

describe('numeric input', () => {
  it('folds Arabic-Indic and Eastern Arabic digits and their separators', () => {
    expect(normalizeNumericInput('٥٠')).toBe('50');
    expect(normalizeNumericInput('۱۲۳')).toBe('123');
    expect(normalizeNumericInput('١٢٫٥')).toBe('12.5');
    expect(normalizeNumericInput('1٬234')).toBe('1234');
    expect(normalizeNumericInput('1 234')).toBe('1234');
  });

  it('parses typed money into integer minor units', () => {
    expect(parseMoneyInput('50')).toBe(5000);
    expect(parseMoneyInput('٥٠')).toBe(5000);
    expect(parseMoneyInput('12.5')).toBe(1250);
    expect(parseMoneyInput('0')).toBeUndefined();
    expect(parseMoneyInput('1.234')).toBeUndefined();
    expect(parseMoneyInput('-5')).toBeUndefined();
    expect(parseMoneyInput('')).toBeUndefined();
    expect(parseMoneyInput(undefined)).toBeUndefined();
  });

  it('parses quantities with up to three decimals', () => {
    expect(parseQuantityInput('0.333')).toBe(0.333);
    expect(parseQuantityInput('٢')).toBe(2);
    expect(parseQuantityInput('1.2345')).toBeUndefined();
    expect(parseQuantityInput('')).toBeUndefined();
  });

  it('keeps the text patterns in step with the parsers', () => {
    expect(MONEY_TEXT.test('12.34')).toBe(true);
    expect(MONEY_TEXT.test('12.345')).toBe(false);
    expect(QUANTITY_TEXT.test('1.234')).toBe(true);
    expect(QUANTITY_TEXT.test('1.2345')).toBe(false);
  });
});
