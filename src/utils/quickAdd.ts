import type { QuantityUnit } from '@/types';
import { categoryKeyVariants, defaultCategoryKeyIndex } from './categoryMatch';
import { normalizeText } from './search';
import { parseMoneyInput } from './input';
import { foldWord, spokenNumbersToDigits, type SpokenNumberAnchorContext } from './spokenNumbers';

/**
 * Free-text purchase parser for the Quick add screen.
 *
 * It accepts one or more items in English or Arabic, with Arabic-Indic digits,
 * and extracts the product name, quantity, unit, item note, price and an
 * explicit category. Examples:
 *
 *   2 kg tomato for 50
 *   I bought 2kg tomoto by 50
 *   ٢ كيلو طماطم ب ٥٠ ج
 *   Milk 2 L for 30
 *   3 bottles of water 15
 *   اشتريت ٢ كيلو طماطم ب ٥٠ من الخضار
 *   معطر ملابس (بريحة النظافة) ب ١٠٠ جنيه من المنظفات
 *   اشتريت شامبو للشعر ب ٢٠٠ و ٢ كيلو بطاطس
 *
 * The parser is deliberately forgiving and never touches the database; the
 * preview screen lets the user verify (and edit) the result before anything is
 * written. Multi-item parsing is an orchestration layer: the same single-item
 * routine parses every detected segment, so there is only one parsing engine.
 */

export type QuickAddErrorReason = 'name' | 'quantity' | 'price';

export type QuickAddWarningCode =
  | 'ambiguousConjunction'
  | 'unmatchedParenthesis'
  | 'unparsedNumbers'
  | 'missingProduct';

export interface ParsedQuickAddCategory {
  id?: string;
  name: string;
  /** Set by the preview resolver: the category does not exist yet. */
  isNew?: boolean;
}

export interface ParsedQuickAddEntry {
  raw: string;
  name: string;
  /** Variant or extra detail typed in parentheses, e.g. "للشعر الجاف". */
  note?: string;
  quantity: number;
  unit: QuantityUnit;
  /** False when the unit was defaulted because the user only typed a name. */
  unitExplicit: boolean;
  /** Total paid for the line. Missing when the user is only planning. */
  totalPriceMinor?: number;
  /** Best-known category id (explicit mention or inferred from the name). */
  categoryId: string;
  /** The category explicitly typed by the user, when any. */
  category?: ParsedQuickAddCategory;
  confidence: number;
  requiresConfirmation: boolean;
  warnings?: QuickAddWarningCode[];
}

export interface QuickAddParseError {
  raw: string;
  reason: QuickAddErrorReason;
}

export interface QuickAddParseResult {
  entries: ParsedQuickAddEntry[];
  errors: QuickAddParseError[];
}

export interface MultiItemParseResult {
  items: ParsedQuickAddEntry[];
  errors: QuickAddParseError[];
  confidence: number;
  requiresConfirmation: boolean;
  warnings: QuickAddWarningCode[];
  originalText: string;
}

const FALLBACK_CATEGORY = 'groceries';

const DIGITS: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

const UNIT_ALIASES: readonly { unit: QuantityUnit; aliases: readonly string[] }[] = [
  {
    unit: 'kg',
    aliases: [
      'kilograms',
      'kilogram',
      'kilos',
      'kilo',
      'kgs',
      'kg',
      'كيلوجرام',
      'كيلوغرام',
      'كيلو',
      'كجم',
      'كج',
      'كغ',
    ],
  },
  { unit: 'g', aliases: ['grams', 'gram', 'gr', 'g', 'جرامات', 'جرام', 'غرام', 'جم'] },
  { unit: 'L', aliases: ['litres', 'litre', 'liters', 'liter', 'ltr', 'lt', 'l', 'لترات', 'لتر'] },
  { unit: 'ml', aliases: ['milliliters', 'millilitres', 'milliliter', 'millilitre', 'ml', 'مليلتر', 'مل'] },
  {
    unit: 'piece',
    aliases: [
      'pieces',
      'piece',
      'pcs',
      'pc',
      'حبات',
      'حبة',
      'حبه',
      'قطع',
      'قطعة',
      'قطعه',
      'فردة',
      'فرده',
      'فرد',
      'أطباق',
      'اطباق',
      'طبق',
      'فرخة',
      'فرخات',
    ],
  },
  {
    unit: 'pack',
    aliases: ['packets', 'packet', 'packs', 'pack', 'باكيت', 'باكت', 'باكو', 'عبوات', 'عبوة', 'عبوه'],
  },
  {
    unit: 'bag',
    aliases: ['bags', 'bag', 'أكياس', 'اكياس', 'شيكارة', 'شيكاره', 'شوال', 'شنطة', 'شنطه', 'كيس'],
  },
  {
    unit: 'box',
    aliases: ['boxes', 'box', 'صناديق', 'صندوق', 'علب', 'علبة', 'علبه'],
  },
  {
    unit: 'bottle',
    aliases: ['bottles', 'bottle', 'زجاجات', 'زجاجة', 'زجاجه', 'قزازة', 'قزازه', 'قزاز', 'إزازة', 'ازازه', 'ازازة'],
  },
  {
    unit: 'carton',
    aliases: ['cartons', 'carton', 'كراتين', 'كرتونة', 'كرتونه', 'كرتون'],
  },
  { unit: 'dozen', aliases: ['dozens', 'dozen', 'دستة', 'دسته', 'دست'] },
  { unit: 'bunch', aliases: ['bunches', 'bunch', 'حزم', 'حزمة', 'حزمه', 'ربطات', 'ربطة', 'ربطه'] },
  { unit: 'jar', aliases: ['jars', 'jar', 'جراكن', 'جركن', 'برطمانات', 'برطمان'] },
  { unit: 'can', aliases: ['cans', 'can', 'كانز', 'كان'] },
  { unit: 'bar', aliases: ['bars', 'bar', 'بار'] },
];

const CURRENCY_ALIASES = [
  'pounds',
  'pound',
  'dollars',
  'dollar',
  'ريال',
  'دولار',
  'جنيه',
  'جنية',
  'جنية',
  'egp',
  'usd',
  'sar',
  'le',
  'e£',
  'ج.م',
  'ر.س',
  '£',
  '$',
];

/** Standalone Arabic `ج` is the everyday abbreviation for the Egyptian pound. */
const EGYPTIAN_POUND = 'ج';

const PRICE_PREPOSITIONS = [
  'بسعر',
  'بمبلغ',
  'السعر',
  'سعر',
  'ثمن',
  'بـ',
  'for',
  'by',
  'at',
  'ب',
];

const UNIT_KEYS = new Set<string>();
for (const entry of UNIT_ALIASES) {
  for (const alias of entry.aliases) UNIT_KEYS.add(foldWord(alias));
}

const CURRENCY_KEYS = new Set<string>([...CURRENCY_ALIASES, EGYPTIAN_POUND].map(foldWord));
const PRICE_PREPOSITION_KEYS = new Set<string>(PRICE_PREPOSITIONS.map(foldWord));

/**
 * Decides whether a spoken number word in *typed* text is really a number.
 *
 * Arabic number words double as ordinary words: "ميه" is a hundred and also
 * water, "واحد" is one and also a name. A phrase is only converted when a unit,
 * a currency or a price preposition sits beside it, or when it is a compound
 * number such as "مية وخمسين" that cannot be a product name.
 */
function isAnchoredNumberPhrase({ before, after, words }: SpokenNumberAnchorContext): boolean {
  if (after && (UNIT_KEYS.has(after) || CURRENCY_KEYS.has(after))) return true;
  if (before && PRICE_PREPOSITION_KEYS.has(before)) return true;
  return words.length > 1;
}

const FILLER_WORDS = [
  'i',
  'bought',
  'buy',
  'bay',
  'purchased',
  'purchase',
  'got',
  'get',
  'please',
  'add',
  'new',
  'of',
  'the',
  'a',
  'an',
  'with',
  'from',
  'category',
];

const ARABIC_FILLER_WORDS = [
  'اشتريت',
  'أشتريت',
  'شريت',
  'جبت',
  'مشتري',
  'اشتري',
  'أشتري',
  'شراء',
  'هات',
  'عايز',
  'عاوز',
  'محتاج',
  'محتاجه',
  'محتاجة',
  'أريد',
  'اريد',
  'من',
  'قسم',
  'فئة',
  'فئه',
  'تصنيف',
];

/** Words that introduce a new purchase when they follow a conjunction. */
const INTENT_WORDS = [
  'i',
  'bought',
  'buy',
  'purchased',
  'got',
  'please',
  'add',
  'اشتريت',
  'أشتريت',
  'شريت',
  'جبت',
  'هات',
  'عايز',
  'عاوز',
  'محتاج',
  'محتاجه',
  'محتاجة',
  'أريد',
  'اريد',
];

const LETTERS = 'A-Za-z\\u0600-\\u06FF';
const NON_LETTER_BEFORE = `(?:^|[^${LETTERS}])`;
const NOT_LETTER_AFTER = `(?![${LETTERS}])`;

const ESCAPE_REGEX = /[.*+?^${}()|[\]\\]/g;
function escapePattern(value: string): string {
  return value.replace(ESCAPE_REGEX, '\\$&');
}

const UNIT_PATTERN = UNIT_ALIASES.flatMap((entry) => entry.aliases)
  .sort((a, b) => b.length - a.length)
  .map(escapePattern)
  .join('|');

const UNIT_BY_ALIAS = new Map<string, QuantityUnit>();
for (const entry of UNIT_ALIASES) {
  for (const alias of entry.aliases) UNIT_BY_ALIAS.set(alias.toLocaleLowerCase('en'), entry.unit);
}

const QUANTITY_REGEX = new RegExp(
  `(\\d+(?:[.,]\\d+)?)\\s*(?:${UNIT_PATTERN})${NOT_LETTER_AFTER}`,
  'iu',
);

const QUANTITY_AT_START_REGEX = new RegExp(
  `^(\\d+(?:[.,]\\d+)?)\\s*(?:${UNIT_PATTERN})${NOT_LETTER_AFTER}`,
  'iu',
);

const UNIT_WORD_REGEX = new RegExp(
  `${NON_LETTER_BEFORE}(?:${UNIT_PATTERN})${NOT_LETTER_AFTER}`,
  'iu',
);

const UNIT_AT_START_REGEX = new RegExp(`^(?:${UNIT_PATTERN})${NOT_LETTER_AFTER}`, 'iu');

const CURRENCY_PATTERN = [...CURRENCY_ALIASES, EGYPTIAN_POUND]
  .sort((a, b) => b.length - a.length)
  .map(escapePattern)
  .join('|');

const CURRENCY_PRICE_REGEX = new RegExp(
  `(\\d+(?:[.,]\\d+)?)\\s*(?:${CURRENCY_PATTERN})${NOT_LETTER_AFTER}`,
  'iu',
);

const PREPOSITION_PRICE_REGEX = new RegExp(
  `${NON_LETTER_BEFORE}(?:${PRICE_PREPOSITIONS.map(escapePattern).join('|')})(?:\\s*)(\\d+(?:[.,]\\d+)?)`,
  'iu',
);

const NUMBER_AFTER_UNIT_REGEX = new RegExp(`^\\s*(?:${UNIT_PATTERN})${NOT_LETTER_AFTER}`, 'iu');

const NUMBER_REGEX = /\d+(?:[.,]\d+)?/g;

const FRACTION_WORDS = '(?:نص|نصف|نصفة)';

const CATEGORY_INDICATORS = new Set([
  'من',
  'قسم',
  'فئة',
  'فئه',
  'تصنيف',
  'category',
  'department',
  'dept',
  'from',
]);

const ENGLISH_CATEGORY_INDICATORS = new Set(['category', 'department', 'dept', 'from']);

interface Span {
  start: number;
  end: number;
}

interface Word {
  value: string;
  bare: string;
  start: number;
  end: number;
}

interface QuickAddSegment {
  text: string;
  start: number;
  end: number;
  /** True when the segment follows a hard separator such as a comma. */
  continuation: boolean;
}

interface CategoryMention {
  span: Span;
  name: string;
  id?: string;
}

function normalizeInput(value: string): string {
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

function parseNumber(value: string): number {
  const text = value.trim();
  // `1,000` is a thousands separator; `2,5` is an Arabic decimal comma.
  const normalized = /^\d{1,3}(?:,\d{3})+$/.test(text)
    ? text.replaceAll(',', '')
    : text.replace(',', '.');
  return Number(normalized);
}

function overlaps(span: Span, spans: readonly Span[]): boolean {
  return spans.some((other) => span.start < other.end && other.start < span.end);
}

function maskSpans(text: string, spans: readonly Span[]): string {
  if (spans.length === 0) return text;
  const characters = text.split('');
  for (const span of spans) {
    for (let index = span.start; index < span.end && index < characters.length; index += 1) {
      characters[index] = ' ';
    }
  }
  return characters.join('');
}

function withoutSpans(text: string, spans: readonly Span[]): string {
  return maskSpans(text, spans);
}

function trimSegment(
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

function isHardSeparator(input: string, index: number): boolean {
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
function hardSplit(input: string): QuickAddSegment[] {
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
function findNoteSpans(value: string): Span[] {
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

interface NoteExtraction {
  text: string;
  note?: string;
  unmatched: boolean;
}

/**
 * Removes parenthetical notes from the parsing text while preserving their
 * content. Unmatched opening parentheses are kept as normal text so no
 * meaningful input is silently discarded.
 */
function extractNotes(value: string): NoteExtraction {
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
function stripAttachedConjunction(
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

function stripLeadingConjunction(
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

function applyFractions(value: string): string {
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

function tokenize(value: string): Word[] {
  const words: Word[] = [];
  for (const match of value.matchAll(/\S+/g)) {
    const start = match.index ?? 0;
    const token = match[0];
    const bare = token.replace(/[.,;:!?،؛：()\[\]{}"'“”«»]+/g, '');
    if (!bare) continue;
    words.push({ value: token, bare, start, end: start + token.length });
  }
  return words;
}

function wordKey(word: Word): string[] {
  return categoryKeyVariants(word.bare);
}

function isIndicator(word: Word): boolean {
  return wordKey(word).some((key) => CATEGORY_INDICATORS.has(key));
}

function isEnglishIndicator(word: Word): boolean {
  return wordKey(word).some((key) => ENGLISH_CATEGORY_INDICATORS.has(key));
}

function isUnitWord(word: Word): boolean {
  return wordKey(word).some((key) => UNIT_BY_ALIAS.has(key));
}

function isBoundaryWord(word: Word): boolean {
  if (/\d/.test(word.bare)) return true;
  if (isUnitWord(word)) return true;
  if (wordKey(word).some((key) => ['نص', 'نصف', 'نصفه', 'ربع'].includes(key))) return true;
  if (wordKey(word).some((key) => PRICE_PREPOSITIONS.includes(key))) return true;
  if (wordKey(word).some((key) => ARABIC_FILLER_WORDS.some((value) => normalizeText(value) === key))) {
    return true;
  }
  return false;
}

/** Reads the candidate category phrase after an indicator. */
function readCategoryPhrase(
  words: readonly Word[],
  startIndex: number,
): { count: number; newCount: number } | null {
  if (startIndex >= words.length) return null;
  // The next word is another indicator or filler ("من قسم …"): let the loop
  // advance to that indicator instead of absorbing it into the category name.
  if (isBoundaryWord(words[startIndex]!)) return null;
  let count = 0;
  for (let index = startIndex; index < words.length && count < 4; index += 1) {
    const word = words[index]!;
    const previous = index > startIndex ? words[index - 1]! : undefined;
    if (previous) {
      // A masked price/quantity leaves a visible gap; it marks the boundary.
      if (word.start - previous.end > 1) break;
      if (isBoundaryWord(word)) break;
    }
    count += 1;
  }
  if (count === 0) return null;
  return { count, newCount: Math.min(count, 3) };
}

function matchKnownCategoryPhrase(
  words: readonly Word[],
  startIndex: number,
  maxCount: number,
): { id: string; count: number } | null {
  const index = defaultCategoryKeyIndex();
  for (let count = Math.min(maxCount, words.length - startIndex); count >= 1; count -= 1) {
    const slice = words.slice(startIndex, startIndex + count);
    if (slice.length !== count) continue;
    const contiguous = slice.every(
      (word, position) => position === 0 || word.start - slice[position - 1]!.end <= 1,
    );
    if (!contiguous) continue;
    const phrase = slice.map((word) => word.bare).join(' ');
    for (const variant of categoryKeyVariants(phrase)) {
      const id = index.get(variant);
      if (id) return { id, count };
    }
  }
  return null;
}

function matchKnownCategoryName(name: string): string | undefined {
  const index = defaultCategoryKeyIndex();
  for (const variant of categoryKeyVariants(name)) {
    const id = index.get(variant);
    if (id) return id;
  }
  return undefined;
}

function isUsableCategoryName(name: string): boolean {
  const trimmed = name.trim();
  if (trimmed.length < 2) return false;
  if (/\d/.test(trimmed)) return false;
  if (!/[\p{L}]/u.test(trimmed)) return false;
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 3) return false;
  const key = categoryKeyVariants(trimmed);
  if (key.some((variant) => UNIT_BY_ALIAS.has(variant))) return false;
  return true;
}

function hasItemDetails(value: string): boolean {
  const text = normalizeInput(extractNotes(value).text);
  if (!text) return false;
  if (QUANTITY_REGEX.test(applyFractions(text))) return true;
  if (UNIT_WORD_REGEX.test(applyFractions(text))) return true;
  if (PREPOSITION_PRICE_REGEX.test(text)) return true;
  return false;
}

/**
 * Finds an explicit category and the exact span it occupies.
 *
 * It supports the forms from the specification:
 *   - `من الخضار`, `قسم الخضار`, `فئة الخضار`, `تصنيف الخضار`
 *   - `المنظفات: ...`
 *   - category first: `البقالة ٣ أكياس مكرونة`
 *
 * Only a recognized built-in alias or an unmistakable indicator creates a
 * category, so ordinary product names are never turned into categories.
 */
function extractCategory(text: string, masked: string): CategoryMention | undefined {
  const words = tokenize(masked);

  // 1. Indicator followed by a category phrase.
  for (let index = 0; index < words.length; index += 1) {
    const word = words[index]!;
    if (!isIndicator(word)) continue;
    const phrase = readCategoryPhrase(words, index + 1);
    if (!phrase) continue;

    const known = matchKnownCategoryPhrase(words, index + 1, phrase.count);
    if (known) {
      const startWord = words[index + 1]!;
      const endWord = words[index + known.count]!;
      return {
        id: known.id,
        name: text.slice(startWord.start, endWord.end).trim(),
        span: { start: word.start, end: endWord.end },
      };
    }

    // English "from"/"category" only accepts a known category name; creating a
    // category from free English prose would be too eager.
    if (isEnglishIndicator(word)) continue;

    const nameWords = words.slice(index + 1, index + 1 + phrase.newCount);
    if (nameWords.length === 0) continue;
    const name = text.slice(nameWords[0]!.start, nameWords[nameWords.length - 1]!.end).trim();
    if (!isUsableCategoryName(name)) continue;
    return {
      name,
      span: { start: word.start, end: nameWords[nameWords.length - 1]!.end },
    };
  }

  // 2. `Category: product …`
  const colon = /^\s*([^:：]{2,40})\s*[:：]/.exec(masked);
  if (colon) {
    const name = colon[1]!.trim();
    const leadingSpace = colon[0].length - colon[0].trimStart().length;
    const span = { start: leadingSpace, end: colon[0].length };
    const known = matchKnownCategoryName(name);
    if (known) return { id: known, name, span };
    const after = masked.slice(colon[0].length);
    if (isUsableCategoryName(name) && name.split(/\s+/).length <= 3 && hasItemDetails(after)) {
      return { name, span };
    }
  }

  // 3. Category first without an indicator: `البقالة ٣ أكياس مكرونة`.
  // Require a product word after the quantity, otherwise "لحوم ٢ كيلو" (a
  // product with a quantity) would be mistaken for a category declaration.
  const knownLeading = matchKnownCategoryPhrase(words, 0, 4);
  if (knownLeading) {
    const next = words[knownLeading.count];
    const nextIsQuantity =
      next &&
      (/\d/.test(next.bare) ||
        isUnitWord(next) ||
        wordKey(next).some((key) => ['نص', 'نصف', 'نصفه', 'ربع'].includes(key)));
    if (nextIsQuantity) {
      const quantityHasProduct = (() => {
        const after = words.slice(knownLeading.count);
        if (after.length === 0) return false;
        const first = after[0]!;
        if (/\d/.test(first.bare)) {
          // digit + unit + product
          return after.length >= 3 && isUnitWord(after[1]!);
        }
        // unit + product
        return after.length >= 2 && isUnitWord(first);
      })();
      if (quantityHasProduct) {
        const endWord = words[knownLeading.count - 1]!;
        return {
          id: knownLeading.id,
          name: text.slice(words[0]!.start, endWord.end).trim(),
          span: { start: words[0]!.start, end: endWord.end },
        };
      }
    }
  }

  return undefined;
}

function stripFiller(value: string): string {
  let text = value;
  for (const word of FILLER_WORDS) {
    text = text.replace(new RegExp(`\\b${escapePattern(word)}\\b`, 'giu'), ' ');
  }
  for (const word of ARABIC_FILLER_WORDS) {
    text = text.replace(
      new RegExp(`${NON_LETTER_BEFORE}${escapePattern(word)}${NOT_LETTER_AFTER}`, 'gu'),
      ' ',
    );
  }
  // Remaining standalone Arabic prepositions/currency abbreviations.
  text = text.replace(
    new RegExp(`${NON_LETTER_BEFORE}(?:ب|ج|جنيه|جنية|ريال|دولار)${NOT_LETTER_AFTER}`, 'gu'),
    ' ',
  );
  return text
    .replace(/[.,;:!?،؛\-–—]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function displayName(value: string): string {
  const trimmed = value.replace(/^["'“”«»]+|["'“”«»]+$/g, '').trim();
  if (/^[a-z]/.test(trimmed)) {
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  }
  return trimmed;
}

const ARABIC_WORD_PREFIXES = ['وال', 'بال', 'كال', 'فال', 'لل', 'ال'];

/** "اللحوم" and "لحوم" are the same word; "للشعر" and "شعر" too. */
function categoryWordKey(word: string): string {
  for (const prefix of ARABIC_WORD_PREFIXES) {
    if (word.startsWith(prefix) && word.length - prefix.length >= 3) {
      return word.slice(prefix.length);
    }
  }
  return word;
}

function categoryNameWords(value: string): string[] {
  return normalizeText(value)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map(categoryWordKey);
}

/**
 * Picks a category from the product name.
 *
 * Matching is per whole word and the earliest word wins, so a qualifier cannot
 * drag a product into the wrong category: "جبنة رومي" is dairy because "جبنة"
 * comes first, even though "رومي" (turkey) is a meat keyword. A longer phrase
 * wins over a shorter one at the same position.
 */
function inferCategory(name: string): string {
  const words = categoryNameWords(name);
  if (words.length === 0) return FALLBACK_CATEGORY;

  let best: { id: string; position: number; length: number } | undefined;
  for (const category of CATEGORY_KEYWORDS) {
    for (const keyword of category.words) {
      const parts = categoryNameWords(keyword);
      if (parts.length === 0 || parts.length > words.length) continue;
      for (let start = 0; start + parts.length <= words.length; start += 1) {
        if (!parts.every((part, offset) => words[start + offset] === part)) continue;
        const candidate = { id: category.id, position: start, length: parts.join(' ').length };
        if (
          !best ||
          candidate.position < best.position ||
          (candidate.position === best.position && candidate.length > best.length)
        ) {
          best = candidate;
        }
      }
    }
  }
  return best?.id ?? FALLBACK_CATEGORY;
}

function isNumberFollowedByUnit(text: string, end: number): boolean {
  return NUMBER_AFTER_UNIT_REGEX.test(text.slice(end));
}

function hasPriceLikeNumber(value: string): boolean {
  const text = normalizeInput(extractNotes(value).text);
  if (!text) return false;
  if (CURRENCY_PRICE_REGEX.test(text) || PREPOSITION_PRICE_REGEX.test(text)) return true;
  for (const match of text.matchAll(NUMBER_REGEX)) {
    const end = (match.index ?? 0) + match[0].length;
    if (!isNumberFollowedByUnit(text, end)) return true;
  }
  return false;
}

function hasQuantityUnit(value: string): boolean {
  const text = applyFractions(normalizeInput(extractNotes(value).text));
  if (!text) return false;
  return QUANTITY_REGEX.test(text) || UNIT_WORD_REGEX.test(text);
}

function stripIntentPrefix(value: string): string {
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

function startsWithItemSignal(value: string): boolean {
  const text = stripIntentPrefix(applyFractions(normalizeInput(extractNotes(value).text)));
  if (!text) return false;
  return QUANTITY_AT_START_REGEX.test(text) || UNIT_AT_START_REGEX.test(text);
}

/** Options every entry point accepts. */
export interface QuickAddParseOptions {
  /**
   * Product names already in the catalogue. A known product name right after
   * "و" is the strongest boundary signal there is, so "٢ كيلو طماطم وخيار"
   * splits while "شامبو وبلسم" stays one name until the catalogue knows it.
   */
  knownProducts?: readonly string[];
}

function catalogueKey(name: string): string {
  return foldWord(normalizeText(name));
}

function buildCatalogue(names: readonly string[] | undefined): ReadonlySet<string> | undefined {
  if (!names || names.length === 0) return undefined;
  const keys = new Set<string>();
  for (const name of names) {
    const key = catalogueKey(name);
    if (key) keys.add(key);
  }
  return keys.size > 0 ? keys : undefined;
}

/** True when the text right after a conjunction starts with a known product. */
function startsWithKnownProduct(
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
function findConjunctionBoundaries(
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

function conjunctionSplit(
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

function splitSegments(input: string, catalogue?: ReadonlySet<string>): QuickAddSegment[] {
  return hardSplit(input).flatMap((segment) => conjunctionSplit(segment, catalogue));
}

function parseLine(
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

const CATEGORY_KEYWORDS: readonly { id: string; words: readonly string[] }[] = [
  {
    id: 'vegetables',
    words: ['tomato', 'tomatoes', 'طماطم', 'بندورة', 'cucumber', 'خيار', 'onion', 'بصل', 'potato', 'بطاطس', 'بطاطا', 'carrot', 'جزر', 'pepper', 'فلفل', 'lettuce', 'خس', 'eggplant', 'باذنجان', 'zucchini', 'كوسة', 'garlic', 'ثوم', 'spinach', 'سبانخ', 'mushroom', 'مشروم'],
  },
  {
    id: 'fruits',
    words: ['apple', 'تفاح', 'banana', 'موز', 'orange', 'برتقال', 'mango', 'مانجو', 'مانجا', 'grape', 'عنب', 'strawberry', 'فراولة', 'peach', 'خوخ', 'melon', 'بطيخ', 'شهد', 'dates', 'تمر', 'lemon', 'ليمون'],
  },
  {
    id: 'meat',
    words: ['chicken', 'فراخ', 'دجاج', 'meat', 'لحمة', 'لحم', 'beef', 'بقر', 'lamb', 'ضاني', 'fish', 'سمك', 'turkey', 'رومي', 'sausage', 'سجق', 'shrimp', 'جمبري'],
  },
  {
    id: 'dairy',
    words: ['milk', 'لبن', 'حليب', 'cheese', 'جبنة', 'جبن', 'egg', 'eggs', 'بيض', 'yogurt', 'زبادي', 'butter', 'زبدة', 'cream', 'قشطة', 'لبنة'],
  },
  {
    id: 'bakery',
    words: ['bread', 'عيش', 'خبز', 'toast', 'توست', 'croissant', 'كرواسون', 'cake', 'كيك', 'pastry', 'فطير', 'biscuit', 'بسكوت'],
  },
  {
    id: 'pharmacy',
    words: ['medicine', 'دوا', 'دواء', 'tablet', 'حبوب', 'pharmacy', 'صيدلية', 'vitamin', 'فيتامين', 'bandage', 'لاصق'],
  },
  {
    id: 'household',
    words: ['detergent', 'منظف', 'مسحوق', 'soap', 'صابون', 'tissue', 'مناديل', 'bleach', 'كلور', 'sponge', 'سلك', 'broom', 'مقشة', 'معطر', 'freshener'],
  },
  {
    id: 'personal-care',
    words: ['shampoo', 'شامبو', 'toothpaste', 'معجون', 'toothbrush', 'فرشاة', 'deodorant', 'مزيل', 'razor', 'شفرة', 'lotion', 'لوشن'],
  },
  {
    id: 'fuel',
    words: ['petrol', 'بنزين', 'diesel', 'سولار', 'gas', 'غاز'],
  },
  {
    id: 'bills',
    words: ['bill', 'فاتورة', 'electricity', 'كهرباء', 'water bill', 'فاتورة مياه', 'internet', 'نت', 'phone', 'تليفون'],
  },
  {
    id: 'restaurants',
    words: ['restaurant', 'مطعم', 'pizza', 'بيتزا', 'sandwich', 'ساندوتش', 'burger', 'برجر', 'coffee', 'قهوة'],
  },
  {
    id: 'clothing',
    words: ['shirt', 'قميص', 'pants', 'بنطلون', 'dress', 'فستان', 'shoes', 'جزمة', 'حذاء', 'socks', 'شراب'],
  },
  {
    id: 'vehicles',
    words: ['car', 'عربية', 'سيارة', 'motorcycle', 'موتوسيكل'],
  },
];

export interface QuickAddDraft {
  name: string;
  quantity: number;
  unit: QuantityUnit;
  totalPriceMinor?: number;
  note?: string;
  categoryName?: string;
}

/** Formats minor units as a price input value: 5050 → "50.5", 5000 → "50". */
function formatPriceInput(minor: number): string {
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
export function serializeQuickAddEntry(entry: QuickAddDraft): string {
  const note = entry.note?.trim() ? ` (${entry.note.trim()})` : '';
  const price =
    entry.totalPriceMinor === undefined ? '' : ` ${formatPriceInput(entry.totalPriceMinor)}`;
  const category = entry.categoryName?.trim() ? ` من ${entry.categoryName.trim()}` : '';
  return `${entry.quantity} ${entry.unit} ${entry.name}${note}${price}${category}`
    .replace(/\s+/g, ' ')
    .trim();
}

function parsedEntrySegments(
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

function rewriteEntry(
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
