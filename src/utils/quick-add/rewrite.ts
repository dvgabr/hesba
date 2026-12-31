import { ParsedQuickAddEntry } from './types';
import { QuickAddSegment } from './vocabulary';
import { QuickAddParseOptions, buildCatalogue, parseLine, splitSegments } from './parse';
import { unitLabel } from '@/constants/units';
import type { Language, QuantityUnit } from '@/types';

export interface QuickAddDraft {
  name: string;
  quantity: number;
  unit: QuantityUnit;
  totalPriceMinor?: number;
  note?: string;
  categoryName?: string;
}

/** Formats minor units as a price input value: 5050 → "50.5", 5000 → "50". */
export function formatPriceInput(minor: number): string {
  const major = minor / 100;
  if (Number.isInteger(major)) return String(major);
  return major.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

/**
 * Rewrites a draft entry into a canonical line that `parseQuickAdd` reads back
 * with the same name, note, quantity, unit, price and category. Used when the
 * user edits a preview row, so the text area and the preview stay one source of
 * truth.
 */
export function serializeQuickAddEntry(
  entry: QuickAddDraft,
  language: Language = 'en',
): string {
  const note = entry.note?.trim() ? ` (${entry.note.trim()})` : '';
  const price =
    entry.totalPriceMinor === undefined ? '' : ` ${formatPriceInput(entry.totalPriceMinor)}`;
  const category = entry.categoryName?.trim() ? ` من ${entry.categoryName.trim()}` : '';
  // The parser accepts both unit languages; following the UI language keeps
  // an Arabic line reading "2 كيلو" instead of switching to "2 kg".
  const unit = unitLabel(entry.unit, undefined, language);
  return `${entry.quantity} ${unit} ${entry.name}${note}${price}${category}`
    .replace(/\s+/g, ' ')
    .trim();
}

export function parsedEntrySegments(
  text: string,
  catalogue?: ReadonlySet<string>,
): { entry: ParsedQuickAddEntry; segment: QuickAddSegment }[] {
  const result: { entry: ParsedQuickAddEntry; segment: QuickAddSegment }[] = [];
  for (const segment of splitSegments(text, catalogue)) {
    const parsed = parseLine(segment.text, segment.continuation, catalogue);
    if (typeof parsed !== 'string') result.push({ entry: parsed, segment });
  }
  return result;
}

export function rewriteEntry(
  text: string,
  entryIndex: number,
  replacement: string | null,
  catalogue?: ReadonlySet<string>,
): string {
  const target = parsedEntrySegments(text, catalogue)[entryIndex];
  if (!target) return text;

  let start = target.segment.start;
  let end = target.segment.end;
  const before = text.slice(0, start);
  const after = text.slice(end);
  if (replacement === null) {
    // Remove one adjacent separator so the remaining text stays well formed.
    const separator = /^\s*(?:[,;؛،\n]|و(?=[\s\p{L}\p{N}]))/u.exec(after);
    if (separator) {
      end += separator[0].length;
    } else if (/[,;؛،]$/.test(before)) {
      start -= 1;
    }
    const next = `${text.slice(0, start)}${text.slice(end)}`;
    return next.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  // A conjunction segment may touch the neighbouring text directly ("… و…").
  // Keep a space so the rewritten line stays parseable.
  const prefix = before && !/[\s,;؛،\n]$/.test(before) ? ' ' : '';
  const suffix = after && !/^[\s,;؛،\n]/.test(after) ? ' ' : '';
  const next = `${before}${prefix}${replacement.trim()}${suffix}${after}`;
  return next.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Replaces one parsed preview entry in the raw text, keeping other items as-is. */
export function replaceQuickAddEntry(
  text: string,
  entryIndex: number,
  replacement: string,
  options: QuickAddParseOptions = {},
): string {
  return rewriteEntry(text, entryIndex, replacement.trim(), buildCatalogue(options.knownProducts));
}

/** Removes one parsed preview entry from the raw text. */
export function removeQuickAddEntry(
  text: string,
  entryIndex: number,
  options: QuickAddParseOptions = {},
): string {
  return rewriteEntry(text, entryIndex, null, buildCatalogue(options.knownProducts));
}
