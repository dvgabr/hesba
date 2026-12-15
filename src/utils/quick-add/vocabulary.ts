import type { QuantityUnit } from '@/types';
import { foldWord } from '../spokenNumbers';
import { type SpokenNumberAnchorContext } from '../spokenNumbers';

export const FALLBACK_CATEGORY = 'groceries';

export const DIGITS: Record<string, string> = {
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

export const UNIT_ALIASES: readonly { unit: QuantityUnit; aliases: readonly string[] }[] = [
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

export const CURRENCY_ALIASES = [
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
export const EGYPTIAN_POUND = 'ج';

export const PRICE_PREPOSITIONS = [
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

export const UNIT_KEYS = new Set<string>();
for (const entry of UNIT_ALIASES) {
  for (const alias of entry.aliases) UNIT_KEYS.add(foldWord(alias));
}

export const CURRENCY_KEYS = new Set<string>([...CURRENCY_ALIASES, EGYPTIAN_POUND].map(foldWord));
export const PRICE_PREPOSITION_KEYS = new Set<string>(PRICE_PREPOSITIONS.map(foldWord));

/**
 * Decides whether a spoken number word in *typed* text is really a number.
 *
 * Arabic number words double as ordinary words: "ميه" is a hundred and also
 * water, "واحد" is one and also a name. A phrase is only converted when a unit,
 * a currency or a price preposition sits beside it, or when it is a compound
 * number such as "مية وخمسين" that cannot be a product name.
 */
export function isAnchoredNumberPhrase({ before, after, words }: SpokenNumberAnchorContext): boolean {
  if (after && (UNIT_KEYS.has(after) || CURRENCY_KEYS.has(after))) return true;
  if (before && PRICE_PREPOSITION_KEYS.has(before)) return true;
  return words.length > 1;
}

export const FILLER_WORDS = [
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

export const ARABIC_FILLER_WORDS = [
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
export const INTENT_WORDS = [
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

export const LETTERS = 'A-Za-z\\u0600-\\u06FF';
export const NON_LETTER_BEFORE = `(?:^|[^${LETTERS}])`;
export const NOT_LETTER_AFTER = `(?![${LETTERS}])`;

export const ESCAPE_REGEX = /[.*+?^${}()|[\]\\]/g;
export function escapePattern(value: string): string {
  return value.replace(ESCAPE_REGEX, '\\$&');
}

export const UNIT_PATTERN = UNIT_ALIASES.flatMap((entry) => entry.aliases)
  .sort((a, b) => b.length - a.length)
  .map(escapePattern)
  .join('|');

export const UNIT_BY_ALIAS = new Map<string, QuantityUnit>();
for (const entry of UNIT_ALIASES) {
  for (const alias of entry.aliases) UNIT_BY_ALIAS.set(alias.toLocaleLowerCase('en'), entry.unit);
}

export const QUANTITY_REGEX = new RegExp(
  `(\\d+(?:[.,]\\d+)?)\\s*(?:${UNIT_PATTERN})${NOT_LETTER_AFTER}`,
  'iu',
);

export const QUANTITY_AT_START_REGEX = new RegExp(
  `^(\\d+(?:[.,]\\d+)?)\\s*(?:${UNIT_PATTERN})${NOT_LETTER_AFTER}`,
  'iu',
);

export const UNIT_WORD_REGEX = new RegExp(
  `${NON_LETTER_BEFORE}(?:${UNIT_PATTERN})${NOT_LETTER_AFTER}`,
  'iu',
);

export const UNIT_AT_START_REGEX = new RegExp(`^(?:${UNIT_PATTERN})${NOT_LETTER_AFTER}`, 'iu');

export const CURRENCY_PATTERN = [...CURRENCY_ALIASES, EGYPTIAN_POUND]
  .sort((a, b) => b.length - a.length)
  .map(escapePattern)
  .join('|');

export const CURRENCY_PRICE_REGEX = new RegExp(
  `(\\d+(?:[.,]\\d+)?)\\s*(?:${CURRENCY_PATTERN})${NOT_LETTER_AFTER}`,
  'iu',
);

export const PREPOSITION_PRICE_REGEX = new RegExp(
  `${NON_LETTER_BEFORE}(?:${PRICE_PREPOSITIONS.map(escapePattern).join('|')})(?:\\s*)(\\d+(?:[.,]\\d+)?)`,
  'iu',
);

export const NUMBER_AFTER_UNIT_REGEX = new RegExp(`^\\s*(?:${UNIT_PATTERN})${NOT_LETTER_AFTER}`, 'iu');

export const NUMBER_REGEX = /\d+(?:[.,]\d+)?/g;

export const FRACTION_WORDS = '(?:نص|نصف|نصفة)';

export const CATEGORY_INDICATORS = new Set([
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

export const ENGLISH_CATEGORY_INDICATORS = new Set(['category', 'department', 'dept', 'from']);

export interface Span {
  start: number;
  end: number;
}

export interface Word {
  value: string;
  bare: string;
  start: number;
  end: number;
}

export interface QuickAddSegment {
  text: string;
  start: number;
  end: number;
  /** True when the segment follows a hard separator such as a comma. */
  continuation: boolean;
}

export interface CategoryMention {
  span: Span;
  name: string;
  id?: string;
}

export const CATEGORY_KEYWORDS: readonly { id: string; words: readonly string[] }[] = [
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
