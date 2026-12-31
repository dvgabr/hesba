import { productNameForms } from './productSynonyms';
import { normalizeText } from './searchNormalize';

export { normalizeText };

/** Legacy products may still contain old bilingual fields in stored JSON. */
export interface SearchableProduct {
  name: string;
  normalizedNames?: readonly string[];
  nameAr?: string;
  nameEn?: string;
  /** User-entered alternate names / command words for this product. */
  synonyms?: readonly string[];
}

/**
 * Every normalized form a product can be found by: its names, bilingual names,
 * stored aliases and the synonym-corrected spelling of each.
 */
export function productSearchTerms(product: SearchableProduct): string[] {
  const terms = new Set<string>();
  for (const value of [
    product.name,
    product.nameAr,
    product.nameEn,
    ...(product.normalizedNames ?? []),
    ...(product.synonyms ?? []),
  ]) {
    if (typeof value !== 'string' || value.length === 0) continue;
    for (const form of productNameForms(value)) terms.add(form);
  }
  return [...terms];
}

/**
 * Normalizes and splits the query once, so filtering a catalog does that work
 * once per keystroke rather than once per product term. Raw and synonym-
 * corrected query forms are both tried, so "لمون" finds "ليمون" and "خبز"
 * finds "عيش".
 */
export function createQueryMatcher(query: string): (terms: readonly string[]) => boolean {
  const forms = productNameForms(query);
  if (forms.length === 0) return () => true;
  const matchers = forms.map((value) => ({ value, parts: value.split(' ') }));
  return (terms) =>
    terms.some((term) =>
      matchers.some(
        ({ value, parts }) =>
          term.includes(value) || parts.every((part) => term.includes(part)),
      ),
    );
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
  if (productNameForms(query).length === 0) return [...products];
  const matches = createQueryMatcher(query);
  return products.filter((product) => matches(productSearchTerms(product)));
}
