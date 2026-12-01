/**
 * Normalizes a single free-text name for matching. Arabic diacritics and
 * spelling variants are handled so names typed in any script still search well.
 */
export function normalizeText(value: string): string {
  return value
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLocaleLowerCase('en')
    .trim();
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

export function matchesQuery(terms: readonly string[], query: string): boolean {
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) return true;
  return terms.some(
    (term) => term.includes(normalizedQuery) || normalizedQuery.split(/\s+/).every((part) => term.includes(part)),
  );
}

export function searchProducts<T extends SearchableProduct>(products: readonly T[], query: string): T[] {
  if (!normalizeText(query)) return [...products];
  return products.filter((product) => matchesQuery(productSearchTerms(product), query));
}
