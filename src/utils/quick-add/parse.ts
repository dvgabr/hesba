import { MultiItemParseResult, ParsedQuickAddEntry, QuickAddErrorReason, QuickAddParseError, QuickAddParseResult, QuickAddWarningCode } from './types';
import { CURRENCY_PRICE_REGEX, LETTERS, NUMBER_REGEX, PREPOSITION_PRICE_REGEX, QUANTITY_REGEX, QuickAddSegment, Span, UNIT_BY_ALIAS, UNIT_WORD_REGEX } from './vocabulary';
import { maskSpans, normalizeInput, overlaps, parseNumber, withoutSpans } from './text';
import { applyFractions, extractNotes, findNoteSpans, hardSplit, stripLeadingConjunction, trimSegment } from './segments';
import { tokenize } from './words';
import { displayName, extractCategory, inferCategory, stripFiller } from './category';
import { hasPriceLikeNumber, hasQuantityUnit, isNumberFollowedByUnit, startsWithItemSignal } from './signals';
import type { QuantityUnit } from '@/types';
import { normalizeText } from '../search';
import { parseMoneyInput } from '../input';
import { foldWord } from '../spokenNumbers';

export interface QuickAddParseOptions {
  /**
   * Product names already in the catalogue. A known product name right after
   * "و" is the strongest boundary signal there is, so "٢ كيلو طماطم وخيار"
   * splits while "شامبو وبلسم" stays one name until the catalogue knows it.
   */
  knownProducts?: readonly string[];
}

export function catalogueKey(name: string): string {
  return foldWord(normalizeText(name));
}

export function buildCatalogue(names: readonly string[] | undefined): ReadonlySet<string> | undefined {
  if (!names || names.length === 0) return undefined;
  const keys = new Set<string>();
  for (const name of names) {
    const key = catalogueKey(name);
    if (key) keys.add(key);
  }
  return keys.size > 0 ? keys : undefined;
}

/** True when the text right after a conjunction starts with a known product. */
export function startsWithKnownProduct(
  remainder: string,
  catalogue: ReadonlySet<string> | undefined,
): boolean {
  if (!catalogue) return false;
  const words = tokenize(remainder)
    .slice(0, 2)
    .map((word) => catalogueKey(word.bare))
    .filter(Boolean);
  if (words.length === 0) return false;
  if (catalogue.has(words[0]!)) return true;
  return words.length > 1 && catalogue.has(`${words[0]} ${words[1]}`);
}

/** Finds `و`/`and` positions that separate two items (not product words). */
export function findConjunctionBoundaries(
  text: string,
  noteSpans: readonly Span[],
  catalogue: ReadonlySet<string> | undefined,
): Span[] {
  const masked = maskSpans(text, noteSpans);
  const words = tokenize(masked);
  const boundaries: Span[] = [];
  let cursor = 0;

  for (const word of words) {
    const bare = word.bare.toLocaleLowerCase('en');
    let after: number | null = null;

    if (bare === 'و' || bare === 'and' || bare === 'then' || bare === 'ثم') {
      after = word.end;
    } else if (/^[\s"'«»]*و/u.test(word.value)) {
      const conjunctionIndex = word.value.indexOf('و');
      after = word.start + conjunctionIndex + 1;
    }

    if (after === null) continue;
    // Never create an empty leading segment.
    if (text.slice(cursor, word.start).trim().length === 0) continue;

    const before = text.slice(cursor, word.start);
    const remainder = text.slice(after);
    if (!remainder.trim()) continue;

    const split =
      startsWithKnownProduct(remainder, catalogue) ||
      startsWithItemSignal(remainder) ||
      ((hasQuantityUnit(before) || hasPriceLikeNumber(before)) &&
        (hasPriceLikeNumber(remainder) || hasQuantityUnit(remainder)));

    if (split) {
      boundaries.push({ start: word.start, end: after });
      cursor = after;
    }
  }

  return boundaries;
}

export function conjunctionSplit(
  segment: QuickAddSegment,
  catalogue: ReadonlySet<string> | undefined,
): QuickAddSegment[] {
  const noteSpans = findNoteSpans(segment.text);
  const boundaries = findConjunctionBoundaries(segment.text, noteSpans, catalogue);
  if (boundaries.length === 0) return [segment];

  const result: QuickAddSegment[] = [];
  let cursor = 0;
  let continuation = segment.continuation;

  const push = (from: number, to: number) => {
    const part = trimSegment(segment.text, from, to, continuation);
    if (part) {
      result.push({
        text: part.text,
        start: segment.start + part.start,
        end: segment.start + part.end,
        continuation,
      });
    }
  };

  for (const boundary of boundaries) {
    push(cursor, boundary.start);
    cursor = boundary.end;
    continuation = false;
  }
  push(cursor, segment.text.length);
  return result;
}

export function splitSegments(input: string, catalogue?: ReadonlySet<string>): QuickAddSegment[] {
  return hardSplit(input).flatMap((segment) => conjunctionSplit(segment, catalogue));
}

export function parseLine(
  line: string,
  continuation: boolean,
  catalogue?: ReadonlySet<string>,
): ParsedQuickAddEntry | QuickAddErrorReason {
  const notes = extractNotes(line);
  let text = normalizeInput(notes.text);
  if (!text) return 'name';
  text = stripLeadingConjunction(text, continuation, catalogue);
  if (!text) return 'name';
  text = applyFractions(text);

  const spans: Span[] = [];
  const priceSpans: Span[] = [];
  let quantity: number | undefined;
  let unit: QuantityUnit | undefined;
  let unitExplicit = false;
  let price: number | undefined;

  const quantityMatch = QUANTITY_REGEX.exec(text);
  if (quantityMatch?.index !== undefined) {
    quantity = parseNumber(quantityMatch[1] ?? '');
    const alias = text
      .slice(quantityMatch.index, quantityMatch.index + quantityMatch[0].length)
      .replace(/^\d+(?:[.,]\d+)?\s*/u, '')
      .trim()
      .toLocaleLowerCase('en');
    unit = UNIT_BY_ALIAS.get(alias);
    if (unit) unitExplicit = true;
    spans.push({ start: quantityMatch.index, end: quantityMatch.index + quantityMatch[0].length });
  }

  const currencyMatch = CURRENCY_PRICE_REGEX.exec(text);
  if (
    currencyMatch?.index !== undefined &&
    !overlaps(
      { start: currencyMatch.index, end: currencyMatch.index + currencyMatch[0].length },
      spans,
    )
  ) {
    price = parseNumber(currencyMatch[1] ?? '');
    spans.push({ start: currencyMatch.index, end: currencyMatch.index + currencyMatch[0].length });
    priceSpans.push({
      start: currencyMatch.index,
      end: currencyMatch.index + currencyMatch[0].length,
    });
  }

  if (price === undefined) {
    const prepositionMatch = PREPOSITION_PRICE_REGEX.exec(text);
    if (prepositionMatch?.index !== undefined) {
      const span = {
        start: prepositionMatch.index,
        end: prepositionMatch.index + prepositionMatch[0].length,
      };
      if (!overlaps(span, spans)) {
        price = parseNumber(prepositionMatch[1] ?? '');
        spans.push(span);
        priceSpans.push(span);
      }
    }
  }

  if (quantity === undefined) {
    // A unit word without a number, e.g. "كيلو طماطم بـ 50" or "علبة مسكن".
    const unitWordMatch = UNIT_WORD_REGEX.exec(text);
    if (unitWordMatch?.index !== undefined) {
      const span = {
        start: unitWordMatch.index,
        end: unitWordMatch.index + unitWordMatch[0].length,
      };
      if (!overlaps(span, spans)) {
        const alias = unitWordMatch[0]
          .replace(new RegExp(`^[^${LETTERS}]+`, 'u'), '')
          .trim()
          .toLocaleLowerCase('en');
        unit = UNIT_BY_ALIAS.get(alias);
        if (unit) {
          unitExplicit = true;
          quantity = 1;
          spans.push(span);
        }
      }
    }
  }

  const category = extractCategory(text, maskSpans(text, priceSpans));
  if (category) spans.push(category.span);

  const remainingNumbers: { value: number; span: Span }[] = [];
  for (const match of text.matchAll(NUMBER_REGEX)) {
    const span = { start: match.index ?? 0, end: (match.index ?? 0) + match[0].length };
    if (overlaps(span, spans)) continue;
    remainingNumbers.push({ value: parseNumber(match[0]), span });
  }

  if (quantity === undefined) {
    if (remainingNumbers.length >= 2) {
      const [first, ...rest] = remainingNumbers;
      quantity = first!.value;
      spans.push(first!.span);
      if (price === undefined) {
        const last = rest[rest.length - 1]!;
        // A number that a unit follows is a quantity, never money. Leaving its
        // span in place raises the unparsed-numbers warning instead of
        // recording a price nobody said.
        if (!isNumberFollowedByUnit(text, last.span.end)) {
          price = last.value;
          spans.push(last.span);
        }
      }
    } else if (remainingNumbers.length === 1) {
      const only = remainingNumbers[0]!;
      const before = text.slice(0, only.span.start).trim();
      if (price === undefined && before.length > 0 && !isNumberFollowedByUnit(text, only.span.end)) {
        price = only.value;
        spans.push(only.span);
      } else {
        quantity = only.value;
        spans.push(only.span);
      }
    }
  } else if (price === undefined && remainingNumbers.length > 0) {
    const last = remainingNumbers[remainingNumbers.length - 1]!;
    if (!isNumberFollowedByUnit(text, last.span.end)) {
      price = last.value;
      spans.push(last.span);
    }
  }

  const name = displayName(stripFiller(withoutSpans(text, spans)));
  if (!name) return 'name';

  // A bare product name is a valid one-piece plan entry. This keeps quick add
  // forgiving: "Milk" adds 1 piece, while "Milk 50" records 1 piece for 50.
  const resolvedQuantity = quantity ?? 1;
  if (!Number.isFinite(resolvedQuantity) || resolvedQuantity <= 0) return 'quantity';

  let roundedPrice: number | undefined;
  if (price !== undefined) {
    if (!Number.isFinite(price) || price <= 0) return 'price';
    // Build the minor value from the typed digits with the same parser every
    // form uses, so 12.345 cannot round one way here and another way on the
    // purchase screen, and a third decimal is refused in both.
    const priceSpan = priceSpans.at(-1);
    const priceSlice = priceSpan ? text.slice(priceSpan.start, priceSpan.end) : '';
    const priceDigits = /(\d+(?:[.,]\d+)?)/.exec(priceSlice)?.[1];
    const minor = parseMoneyInput((priceDigits ?? String(price)).replace(',', '.'));
    if (minor === undefined) return 'price';
    roundedPrice = minor;
  }

  const warnings: QuickAddWarningCode[] = [];
  if (notes.unmatched) warnings.push('unmatchedParenthesis');
  if (/(?:^|\s)(?:و|and|then)(?:\s|$)/iu.test(name)) warnings.push('ambiguousConjunction');
  if (remainingNumbers.some((entry) => !overlaps(entry.span, spans))) {
    warnings.push('unparsedNumbers');
  }

  const categoryId = category?.id ?? inferCategory(name);
  const confidence = Math.max(0.1, 1 - warnings.length * 0.25);

  return {
    raw: line.trim(),
    name,
    note: notes.note,
    quantity: resolvedQuantity,
    unit: unit ?? 'piece',
    unitExplicit,
    totalPriceMinor: roundedPrice,
    categoryId,
    category: category ? { id: category.id, name: category.name } : undefined,
    confidence,
    requiresConfirmation: warnings.length > 0,
    warnings: warnings.length > 0 ? warnings : undefined,
  };
}

/**
 * Parses every item in the input. Multi-item segmentation uses contextual
 * signals (a new quantity+unit, a new price expression, a new purchase phrase)
 * instead of blindly splitting on "و".
 */
export function parseMultipleQuickAddItems(
  input: string,
  options: QuickAddParseOptions = {},
): MultiItemParseResult {
  const items: ParsedQuickAddEntry[] = [];
  const errors: QuickAddParseError[] = [];
  const warnings = new Set<QuickAddWarningCode>();
  const catalogue = buildCatalogue(options.knownProducts);

  for (const segment of splitSegments(input, catalogue)) {
    const result = parseLine(segment.text, segment.continuation, catalogue);
    if (typeof result === 'string') {
      errors.push({ raw: segment.text, reason: result });
      warnings.add('missingProduct');
    } else {
      items.push(result);
      result.warnings?.forEach((warning) => warnings.add(warning));
    }
  }

  const confidence = items.length === 0
    ? 0
    : items.reduce((total, item) => total + item.confidence, 0) / items.length;

  return {
    items,
    errors,
    confidence,
    requiresConfirmation:
      errors.length > 0 ||
      warnings.size > 0 ||
      items.some((item) => item.requiresConfirmation),
    warnings: [...warnings],
    originalText: input,
  };
}

export function parseQuickAdd(text: string, options: QuickAddParseOptions = {}): QuickAddParseResult {
  const result = parseMultipleQuickAddItems(text, options);
  return { entries: result.items, errors: result.errors };
}

