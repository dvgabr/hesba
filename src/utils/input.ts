import { toMinor } from './money';

/**
 * One numeric parser for every text field.
 *
 * Arabic-Indic digits (٠-٩) and Eastern Arabic digits (۰-۹) are what an Arabic
 * keyboard produces, and ٫ is the decimal separator it produces. Quick add
 * already accepted them; every money field in a form rejected them, so a user
 * typing ٥٠ into a price box was told the amount was invalid.
 */
const ARABIC_INDIC = /[\u0660-\u0669]/g;
const EASTERN_ARABIC = /[\u06F0-\u06F9]/g;
const ARABIC_DECIMAL = /\u066B/g;
const GROUP_SEPARATORS = /[\u066C\u060C,\s\u00A0]/g;

/** Folds digits and separators to plain ASCII so the schemas can stay strict. */
export function normalizeNumericInput(value: string): string {
  return value
    .replace(ARABIC_INDIC, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(EASTERN_ARABIC, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(ARABIC_DECIMAL, '.')
    .replace(GROUP_SEPARATORS, '')
    .replace(/\u2212/g, '-');
}

/** Money text: digits with at most two decimals, no sign, no separators. */
export const MONEY_TEXT = /^\d+(?:\.\d{1,2})?$/;

/** Quantity text: digits with at most three decimals, so 0.333 kg is allowed. */
export const QUANTITY_TEXT = /^\d+(?:\.\d{1,3})?$/;

/**
 * Parses typed money into integer minor units. Returns undefined for anything
 * that is not a positive amount with at most two decimals, so the caller can
 * show one validation message instead of guessing at rounding.
 */
export function parseMoneyInput(value: string | undefined | null): number | undefined {
  if (typeof value !== 'string') return undefined;
  const text = normalizeNumericInput(value);
  if (!MONEY_TEXT.test(text)) return undefined;
  try {
    const minor = toMinor(text);
    return minor > 0 ? minor : undefined;
  } catch {
    return undefined;
  }
}

/** Parses a typed quantity (up to three decimals) or returns undefined. */
export function parseQuantityInput(value: string | undefined | null): number | undefined {
  if (typeof value !== 'string') return undefined;
  const text = normalizeNumericInput(value);
  if (!QUANTITY_TEXT.test(text)) return undefined;
  const quantity = Number(text);
  return Number.isFinite(quantity) ? quantity : undefined;
}
