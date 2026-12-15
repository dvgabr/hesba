import { DIGITS, Span, isAnchoredNumberPhrase } from './vocabulary';
import { spokenNumbersToDigits } from '../spokenNumbers';

export function normalizeInput(value: string): string {
  const folded = value
    .replace(/[٠-٩۰-۹]/g, (digit) => DIGITS[digit] ?? digit)
    .replace(/٫/g, '.')
    .replace(/٬/g, '')
    // Tatweel is decorative; removing it makes "بـ" match the plain "ب"
    // preposition and prevents stray marks in product names.
    .replace(/\u0640/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Number words are typed as often as they are dictated ("خمسة كيلو رز"),
  // so the same converter runs here. The anchor keeps a word that is both a
  // number and a product ("ميه" is a hundred and also water) as it was typed.
  return spokenNumbersToDigits(folded, { anchor: isAnchoredNumberPhrase });
}

export function parseNumber(value: string): number {
  const text = value.trim();
  // `1,000` is a thousands separator; `2,5` is an Arabic decimal comma.
  const normalized = /^\d{1,3}(?:,\d{3})+$/.test(text)
    ? text.replaceAll(',', '')
    : text.replace(',', '.');
  return Number(normalized);
}

export function overlaps(span: Span, spans: readonly Span[]): boolean {
  return spans.some((other) => span.start < other.end && other.start < span.end);
}

export function maskSpans(text: string, spans: readonly Span[]): string {
  if (spans.length === 0) return text;
  const characters = text.split('');
  for (const span of spans) {
    for (let index = span.start; index < span.end && index < characters.length; index += 1) {
      characters[index] = ' ';
    }
  }
  return characters.join('');
}

export function withoutSpans(text: string, spans: readonly Span[]): string {
  return maskSpans(text, spans);
}
