import { FRACTION_WORDS, NON_LETTER_BEFORE, NOT_LETTER_AFTER, QuickAddSegment, Span, UNIT_PATTERN } from './vocabulary';
import { maskSpans, parseNumber } from './text';
import { tokenize } from './words';
import { startsWithItemSignal } from './signals';
import { catalogueKey, startsWithKnownProduct } from './parse';

export function trimSegment(
  input: string,
  start: number,
  end: number,
  continuation: boolean,
): QuickAddSegment | null {
  const raw = input.slice(start, end);
  const leading = raw.length - raw.trimStart().length;
  const trailing = raw.length - raw.trimEnd().length;
  const text = raw.trim();
  if (!text) return null;
  return {
    text,
    start: start + leading,
    end: end - trailing,
    continuation,
  };
}

export function isHardSeparator(input: string, index: number): boolean {
  const character = input[index];
  if (character === '\n' || character === '\r') return true;
  if (character === ';' || character === '؛' || character === '،' || character === '+') return true;
  if (character === '|' || character === '｜') return true;
  if (character === ',') {
    const previous = input[index - 1];
    const next = input[index + 1];
    // Keep decimal and thousands separators inside a number.
    return !(previous && next && /\d/.test(previous) && /\d/.test(next));
  }
  return false;
}

/** Splits on line breaks, semicolons, commas and other hard separators. */
export function hardSplit(input: string): QuickAddSegment[] {
  const segments: QuickAddSegment[] = [];
  const push = (start: number, end: number, continuation: boolean) => {
    const segment = trimSegment(input, start, end, continuation);
    if (segment) segments.push(segment);
  };

  let depth = 0;
  let start = 0;
  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    if (character === '(' || character === '（') {
      depth += 1;
    } else if ((character === ')' || character === '）') && depth > 0) {
      depth -= 1;
    }
    if (depth === 0 && isHardSeparator(input, index)) {
      push(start, index, segments.length > 0);
      start = index + 1;
    }
  }
  push(start, input.length, segments.length > 0);
  return segments;
}

/** Parenthesis spans for every well-formed `(…)` group. */
export function findNoteSpans(value: string): Span[] {
  const stack: number[] = [];
  const spans: Span[] = [];
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if (character === '(' || character === '（') {
      stack.push(index);
    } else if ((character === ')' || character === '）') && stack.length > 0) {
      const start = stack.pop()!;
      // Only the outermost group is one note; nested text stays part of it.
      if (stack.length === 0) spans.push({ start, end: index + 1 });
    }
  }
  return spans;
}

export interface NoteExtraction {
  text: string;
  note?: string;
  unmatched: boolean;
}

/**
 * Removes parenthetical notes from the parsing text while preserving their
 * content. Unmatched opening parentheses are kept as normal text so no
 * meaningful input is silently discarded.
 */
export function extractNotes(value: string): NoteExtraction {
  const stack: number[] = [];
  const spans: Span[] = [];
  const notes: string[] = [];
  let unmatched = false;

  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if (character === '(' || character === '（') {
      stack.push(index);
    } else if ((character === ')' || character === '）') && stack.length > 0) {
      const start = stack.pop()!;
      if (stack.length === 0) {
        spans.push({ start, end: index + 1 });
        const inner = value.slice(start + 1, index).replace(/\s+/g, ' ').trim();
        if (inner) notes.push(inner);
      }
    }
  }

  if (stack.length > 0) unmatched = true;

  return {
    text: maskSpans(value, spans),
    note: notes.length > 0 ? notes.join(' · ') : undefined,
    unmatched,
  };
}

/**
 * Removes a conjunction that is glued to the first word of a continuation
 * segment, but only when what follows is recognisably a new item (a catalogue
 * product, a quantity or a unit-first phrase).
 *
 * Arabic writes the conjunction attached ("وخيار"), so "ورق" looks exactly like
 * "و" + "رق". Stripping blindly turned real product names into their last
 * letters; when there is no evidence the "و" is a conjunction, the word is left
 * exactly as the user typed it.
 */
export function stripAttachedConjunction(
  text: string,
  catalogue: ReadonlySet<string> | undefined,
): string {
  const match = /^\s*و(?=[\p{L}])/u.exec(text);
  if (!match) return text;

  const remainder = text.slice(match[0].length);
  if (!remainder) return text;

  // The typed word may itself be a product that starts with "و" ("ورق",
  // "وسادة"). The catalogue is the only reliable way to tell that apart from a
  // conjunction in front of a known product.
  const typed = tokenize(text)[0];
  if (typed && catalogue?.has(catalogueKey(typed.bare))) return text;

  return startsWithKnownProduct(remainder, catalogue) || startsWithItemSignal(remainder)
    ? remainder
    : text;
}

export function stripLeadingConjunction(
  value: string,
  continuation: boolean,
  catalogue?: ReadonlySet<string>,
): string {
  // A standalone token ("و ٢ كيلو", "و خيار") is never part of a word.
  let text = value.replace(/^\s*(?:و|and|then|ثم)\s+/iu, '');
  // "و٣ كيلو" only has a conjunction when a number follows it.
  text = text.replace(/^\s*و(?=\d)/u, '');
  if (continuation) text = stripAttachedConjunction(text, catalogue);
  return text.trim();
}

export function applyFractions(value: string): string {
  let text = value;
  // "٢ كيلو إلا ربع" → "1.75 كيلو". Spoken and typed Egyptian keeps the unit
  // first and subtracts, which the "ربع كيلو" rule below cannot read.
  text = text.replace(
    new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(${UNIT_PATTERN})\\s*(?:إلا|الا)\\s*ربع${NOT_LETTER_AFTER}`, 'giu'),
    (_match, amount: string, unit: string) => `${parseNumber(amount) - 0.25} ${unit}`,
  );
  text = text.replace(
    new RegExp(`(${NON_LETTER_BEFORE})(${UNIT_PATTERN})\\s*(?:إلا|الا)\\s*ربع${NOT_LETTER_AFTER}`, 'giu'),
    (_match, prefix: string, unit: string) => `${prefix}0.75 ${unit}`,
  );
  text = text.replace(
    new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(${UNIT_PATTERN})\\s*(?:إلا|الا)\\s*${FRACTION_WORDS}${NOT_LETTER_AFTER}`, 'giu'),
    (_match, amount: string, unit: string) => `${parseNumber(amount) - 0.5} ${unit}`,
  );
  text = text.replace(
    new RegExp(`(${NON_LETTER_BEFORE})(${UNIT_PATTERN})\\s*(?:إلا|الا)\\s*${FRACTION_WORDS}${NOT_LETTER_AFTER}`, 'giu'),
    (_match, prefix: string, unit: string) => `${prefix}0.5 ${unit}`,
  );
  // "2 كيلو ونص" → "2.5 كيلو"
  text = text.replace(
    new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(${UNIT_PATTERN})\\s*(?:و\\s*)?${FRACTION_WORDS}${NOT_LETTER_AFTER}`, 'giu'),
    (_match, amount: string, unit: string) => `${parseNumber(amount) + 0.5} ${unit}`,
  );
  // "كيلو ونص" → "1.5 كيلو". The captured prefix is re-emitted so a word
  // before the unit ("فراخ كيلو ونص") is not glued to the number.
  text = text.replace(
    new RegExp(`(${NON_LETTER_BEFORE})(${UNIT_PATTERN})\\s*(?:و\\s*)?${FRACTION_WORDS}${NOT_LETTER_AFTER}`, 'giu'),
    (_match, prefix: string, unit: string) => `${prefix}1.5 ${unit}`,
  );
  // "نص كيلو" → "0.5 كيلو"
  text = text.replace(
    new RegExp(`(${NON_LETTER_BEFORE})نص(?:ف|فة)?\\s*(${UNIT_PATTERN})${NOT_LETTER_AFTER}`, 'giu'),
    (_match, prefix: string, unit: string) => `${prefix}0.5 ${unit}`,
  );
  // "ربع كيلو" → "0.25 كيلو"
  text = text.replace(
    new RegExp(`(${NON_LETTER_BEFORE})ربع\\s*(${UNIT_PATTERN})${NOT_LETTER_AFTER}`, 'giu'),
    (_match, prefix: string, unit: string) => `${prefix}0.25 ${unit}`,
  );
  return text;
}
