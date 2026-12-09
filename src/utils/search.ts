function computeNormalizedText(value: string): string {
  return value
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLocaleLowerCase('en')
    .trim();
}

/**
 * Names are normalized over and over (every keystroke re-normalizes every
 * product name), and the input set is small and repetitive, so results are
 * memoized. The cache is bounded so a long session cannot grow it forever.
 */
const NORMALIZE_CACHE_LIMIT = 4000;
const normalizeCache = new Map<string, string>();

/**
 * Normalizes a single free-text name for matching. Arabic diacritics and
 * spelling variants are handled so names typed in any script still search well.
 */
export function normalizeText(value: string): string {
  const cached = normalizeCache.get(value);
  if (cached !== undefined) return cached;
  const result = computeNormalizedText(value);
  if (normalizeCache.size >= NORMALIZE_CACHE_LIMIT) normalizeCache.clear();
  normalizeCache.set(value, result);
  return result;
}

/** Legacy products may still contain old bilingual fields in stored JSON. */
interface SearchableProduct {
  name: string;
  normalizedNames?: readonly string[];
  nameAr?: string;
  nameEn?: string;
}

export function productSearchTerms(product: SearchableProduct): string[] {
  const names = [product.name, product.nameAr, product.nameEn, ...(product.normalizedNames ?? [])].filter(
    (value): value is string => typeof value === 'string' && value.length > 0,
  );
  return [...new Set(names.map(normalizeText))];
}

/**
 * Normalizes and splits the query once, so filtering a catalog does that work
 * once per keystroke rather than once per product term.
 */
export function createQueryMatcher(query: string): (terms: readonly string[]) => boolean {
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) return () => true;
  const parts = normalizedQuery.split(/\s+/);
  return (terms) =>
    terms.some((term) => term.includes(normalizedQuery) || parts.every((part) => term.includes(part)));
}

/**
 * One shared collator: `localeCompare` builds locale data on every call, which
 * is slow on device when sorting a list. Same ordering, created once.
 */
const collator = typeof Intl !== 'undefined' && typeof Intl.Collator === 'function' ? new Intl.Collator() : null;
export const compareText = (a: string, b: string): number => (collator ? collator.compare(a, b) : a.localeCompare(b));

export function matchesQuery(terms: readonly string[], query: string): boolean {
  return createQueryMatcher(query)(terms);
}

export function searchProducts<T extends SearchableProduct>(products: readonly T[], query: string): T[] {
  if (!normalizeText(query)) return [...products];
  const matches = createQueryMatcher(query);
  return products.filter((product) => matches(productSearchTerms(product)));
}
