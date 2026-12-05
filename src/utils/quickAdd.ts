import type { QuantityUnit } from '@/types';
import { normalizeText } from './search';

/**
 * Free-text purchase parser for the Quick add screen.
 *
 * It accepts one purchase per line (or separated by `;` / `,`) in English or
 * Arabic, with Arabic-Indic digits, and extracts the product name, quantity,
 * unit and the total price paid. Examples:
 *
 *   2 kg tomato for 50
 *   I bought 2kg tomoto by 50
 *   ٢ كيلو طماطم ب ٥٠ ج
 *   Milk 2 L for 30
 *   3 bottles of water 15
 *
 * The parser is deliberately forgiving and never touches the database; the
 * preview screen lets the user verify the result before anything is written.
 */

export type QuickAddErrorReason = 'name' | 'quantity' | 'price';

export interface ParsedQuickAddEntry {
  raw: string;
  name: string;
  quantity: number;
  unit: QuantityUnit;
  /** False when the unit was defaulted because the user only typed a name. */
  unitExplicit: boolean;
  /** Total paid for the line. Missing when the user is only planning. */
  totalPriceMinor?: number;
  categoryId: string;
}

export interface QuickAddParseError {
  raw: string;
  reason: QuickAddErrorReason;
}

export interface QuickAddParseResult {
  entries: ParsedQuickAddEntry[];
  errors: QuickAddParseError[];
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
    aliases: ['kilograms', 'kilogram', 'kilos', 'kilo', 'kgs', 'kg', 'كيلوجرام', 'كيلوغرام', 'كيلو', 'كجم', 'كج', 'كغ'],
  },
  { unit: 'g', aliases: ['grams', 'gram', 'gr', 'g', 'جرامات', 'جرام', 'غرام', 'جم'] },
  { unit: 'L', aliases: ['litres', 'litre', 'liters', 'liter', 'ltr', 'lt', 'l', 'لترات', 'لتر'] },
  { unit: 'ml', aliases: ['milliliters', 'millilitres', 'milliliter', 'millilitre', 'ml', 'مليلتر', 'مل'] },
  { unit: 'piece', aliases: ['pieces', 'piece', 'pcs', 'pc', 'حبات', 'حبة', 'قطع', 'قطعة', 'فردة', 'فرد'] },
  { unit: 'pack', aliases: ['packets', 'packet', 'packs', 'pack', 'باكيت', 'باكت', 'باكو', 'عبوات', 'عبوة'] },
  { unit: 'bag', aliases: ['bags', 'bag', 'أكياس', 'اكياس', 'شيكارة', 'شوال', 'كيس'] },
  { unit: 'box', aliases: ['boxes', 'box', 'صناديق', 'صندوق', 'علب', 'علبة'] },
  { unit: 'bottle', aliases: ['bottles', 'bottle', 'زجاجات', 'زجاجة', 'قزازة', 'قزاز'] },
  { unit: 'carton', aliases: ['cartons', 'carton', 'كراتين', 'كرتونة', 'كرتون'] },
  { unit: 'dozen', aliases: ['dozens', 'dozen', 'دستة'] },
  { unit: 'bunch', aliases: ['bunches', 'bunch', 'حزم', 'حزمة'] },
  { unit: 'jar', aliases: ['jars', 'jar', 'برطمانات', 'برطمان'] },
  { unit: 'can', aliases: ['cans', 'can', 'كانز', 'كان'] },
  { unit: 'bar', aliases: ['bars', 'bar', 'بار'] },
];

const CURRENCY_ALIASES = [
  'pounds', 'pound', 'dollars', 'dollar', 'ريال', 'دولار', 'جنيه', 'جنية',
  'egp', 'usd', 'sar', 'le', 'e£', 'ج.م', 'ر.س', '£', '$',
];

/** Standalone Arabic `ج` is the everyday abbreviation for the Egyptian pound. */
const EGYPTIAN_POUND = 'ج';

const PRICE_PREPOSITIONS = ['بسعر', 'بمبلغ', 'بـ', 'for', 'by', 'at', 'ب'];

const FILLER_WORDS = [
  'i', 'bought', 'buy', 'bay', 'purchased', 'purchase', 'got', 'get', 'please',
  'add', 'new', 'of', 'the', 'a', 'an', 'with',
];

const ARABIC_FILLER_WORDS = ['اشتريت', 'شريت', 'جبت', 'مشتري', 'اشتري', 'شراء', 'بسعر', 'بمبلغ'];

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

const UNIT_WORD_REGEX = new RegExp(
  `${NON_LETTER_BEFORE}(?:${UNIT_PATTERN})${NOT_LETTER_AFTER}`,
  'iu',
);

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

const NUMBER_REGEX = /\d+(?:[.,]\d+)?/g;

interface Span {
  start: number;
  end: number;
}

function normalizeInput(value: string): string {
  return value
    .replace(/[٠-٩۰-۹]/g, (digit) => DIGITS[digit] ?? digit)
    .replace(/٫/g, '.')
    .replace(/٬/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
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

function withoutSpans(text: string, spans: readonly Span[]): string {
  const ordered = [...spans].sort((a, b) => a.start - b.start);
  let result = '';
  let cursor = 0;
  for (const span of ordered) {
    if (span.start < cursor) continue;
    result += `${text.slice(cursor, span.start)} `;
    cursor = span.end;
  }
  return result + text.slice(cursor);
}

function stripFiller(value: string): string {
  let text = value;
  for (const word of FILLER_WORDS) {
    text = text.replace(new RegExp(`\\b${escapePattern(word)}\\b`, 'giu'), ' ');
  }
  for (const word of ARABIC_FILLER_WORDS) {
    text = text.replaceAll(word, ' ');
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
    words: ['detergent', 'مسحوق', 'soap', 'صابون', 'tissue', 'مناديل', 'bleach', 'كلور', 'sponge', 'سلك', 'broom', 'مقشة'],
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
    words: ['bill', 'فاتورة', 'electricity', 'كهرباء', 'water', 'مياه', 'internet', 'نت', 'phone', 'تليفون'],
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

function inferCategory(name: string): string {
  const normalized = normalizeText(name);
  for (const category of CATEGORY_KEYWORDS) {
    if (category.words.some((word) => normalized.includes(normalizeText(word)))) {
      return category.id;
    }
  }
  return FALLBACK_CATEGORY;
}

function parseLine(line: string): ParsedQuickAddEntry | QuickAddErrorReason {
  const text = normalizeInput(line);
  if (!text) return 'name';

  const spans: Span[] = [];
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
  if (currencyMatch?.index !== undefined && !overlaps(
    { start: currencyMatch.index, end: currencyMatch.index + currencyMatch[0].length },
    spans,
  )) {
    price = parseNumber(currencyMatch[1] ?? '');
    spans.push({ start: currencyMatch.index, end: currencyMatch.index + currencyMatch[0].length });
  }

  if (price === undefined) {
    const prepositionMatch = PREPOSITION_PRICE_REGEX.exec(text);
    if (prepositionMatch?.index !== undefined) {
      const span = { start: prepositionMatch.index, end: prepositionMatch.index + prepositionMatch[0].length };
      if (!overlaps(span, spans)) {
        price = parseNumber(prepositionMatch[1] ?? '');
        spans.push(span);
      }
    }
  }

  if (quantity === undefined) {
    // A unit word without a number, e.g. "كيلو طماطم بـ 50".
    const unitWordMatch = UNIT_WORD_REGEX.exec(text);
    if (unitWordMatch?.index !== undefined) {
      const span = { start: unitWordMatch.index, end: unitWordMatch.index + unitWordMatch[0].length };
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
        price = last.value;
        spans.push(last.span);
      }
    } else if (remainingNumbers.length === 1) {
      const only = remainingNumbers[0]!;
      const before = text.slice(0, only.span.start).trim();
      if (price === undefined && before.length > 0) {
        price = only.value;
        spans.push(only.span);
      } else {
        quantity = only.value;
        spans.push(only.span);
      }
    }
  } else if (price === undefined && remainingNumbers.length > 0) {
    const last = remainingNumbers[remainingNumbers.length - 1]!;
    price = last.value;
    spans.push(last.span);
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
    roundedPrice = Math.round(price * 100);
    if (roundedPrice <= 0) return 'price';
  }

  return {
    raw: line.trim(),
    name,
    quantity: resolvedQuantity,
    unit: unit ?? 'piece',
    unitExplicit,
    totalPriceMinor: roundedPrice,
    categoryId: inferCategory(name),
  };
}

/** Splits on new lines, Arabic/Latin semicolons and commas that are not thousands separators. */
function splitInput(text: string): string[] {
  return text
    .split(/\r?\n|[;؛]|,(?!\d)/g)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function parseQuickAdd(text: string): QuickAddParseResult {
  const entries: ParsedQuickAddEntry[] = [];
  const errors: QuickAddParseError[] = [];

  for (const line of splitInput(text)) {
    const result = parseLine(line);
    if (typeof result === 'string') {
      errors.push({ raw: line, reason: result });
    } else {
      entries.push(result);
    }
  }

  return { entries, errors };
}

export interface QuickAddDraft {
  name: string;
  quantity: number;
  unit: QuantityUnit;
  totalPriceMinor?: number;
}

/** Formats minor units as a price input value: 5050 → "50.5", 5000 → "50". */
function formatPriceInput(minor: number): string {
  const major = minor / 100;
  if (Number.isInteger(major)) return String(major);
  return major.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

/**
 * Rewrites a draft entry into a canonical line that `parseQuickAdd` reads back
 * with the same name, quantity, unit and price. Used when the user edits a
 * preview row, so the text area and the preview stay one source of truth.
 */
export function serializeQuickAddEntry(entry: QuickAddDraft): string {
  const price =
    entry.totalPriceMinor === undefined ? '' : ` ${formatPriceInput(entry.totalPriceMinor)}`;
  return `${entry.quantity} ${entry.unit} ${entry.name}${price}`.replace(/\s+/g, ' ').trim();
}

function rewriteEntryLine(text: string, entryIndex: number, replacement: string | null): string {
  const lines = splitInput(text);
  let seen = -1;
  const next: string[] = [];

  for (const line of lines) {
    const parsed = parseQuickAdd(line);
    if (parsed.entries.length === 0) {
      next.push(line);
      continue;
    }
    seen += 1;
    if (seen !== entryIndex) {
      next.push(line);
      continue;
    }
    if (replacement !== null) next.push(replacement);
  }

  return next.join('\n');
}

/** Replaces one parsed preview entry in the raw text, keeping other lines as-is. */
export function replaceQuickAddEntry(
  text: string,
  entryIndex: number,
  replacement: string,
): string {
  return rewriteEntryLine(text, entryIndex, replacement);
}

/** Removes one parsed preview entry from the raw text. */
export function removeQuickAddEntry(text: string, entryIndex: number): string {
  return rewriteEntryLine(text, entryIndex, null);
}
