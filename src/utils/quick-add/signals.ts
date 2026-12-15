import { CURRENCY_PRICE_REGEX, INTENT_WORDS, NUMBER_AFTER_UNIT_REGEX, NUMBER_REGEX, PREPOSITION_PRICE_REGEX, QUANTITY_AT_START_REGEX, QUANTITY_REGEX, UNIT_AT_START_REGEX, UNIT_WORD_REGEX, escapePattern } from './vocabulary';
import { normalizeInput } from './text';
import { applyFractions, extractNotes } from './segments';

export function isNumberFollowedByUnit(text: string, end: number): boolean {
  return NUMBER_AFTER_UNIT_REGEX.test(text.slice(end));
}

export function hasPriceLikeNumber(value: string): boolean {
  const text = normalizeInput(extractNotes(value).text);
  if (!text) return false;
  if (CURRENCY_PRICE_REGEX.test(text) || PREPOSITION_PRICE_REGEX.test(text)) return true;
  for (const match of text.matchAll(NUMBER_REGEX)) {
    const end = (match.index ?? 0) + match[0].length;
    if (!isNumberFollowedByUnit(text, end)) return true;
  }
  return false;
}

export function hasQuantityUnit(value: string): boolean {
  const text = applyFractions(normalizeInput(extractNotes(value).text));
  if (!text) return false;
  return QUANTITY_REGEX.test(text) || UNIT_WORD_REGEX.test(text);
}

export function stripIntentPrefix(value: string): string {
  let text = value;
  let changed = true;
  while (changed) {
    changed = false;
    for (const word of INTENT_WORDS) {
      const match = new RegExp(`^\\s*${escapePattern(word)}(?=\\s|$)`, 'iu').exec(text);
      if (match) {
        text = text.slice(match[0].length).trimStart();
        changed = true;
        break;
      }
    }
  }
  return text;
}

export function startsWithItemSignal(value: string): boolean {
  const text = stripIntentPrefix(applyFractions(normalizeInput(extractNotes(value).text)));
  if (!text) return false;
  return QUANTITY_AT_START_REGEX.test(text) || UNIT_AT_START_REGEX.test(text);
}

/** Options every entry point accepts. */
