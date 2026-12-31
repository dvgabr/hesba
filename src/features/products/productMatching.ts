import type { Language, Product } from '@/types';
import { productNameForms } from '@/utils/productSynonyms';
import { compareText, createQueryMatcher, productSearchTerms, searchProducts } from '@/utils/search';

export { compareText };

export function findDuplicateProduct(products: readonly Product[], name: string): Product | undefined {
  const forms = productNameForms(name);
  if (forms.length === 0) return undefined;
  return products.find((product) => {
    const terms = new Set(productSearchTerms(product));
    return forms.some((form) => terms.has(form));
  });
}

/** True when one of `names` matches any name the product is already known by. */
export function productMatchesAnyName(product: Product, names: readonly string[]): boolean {
  const terms = new Set(productSearchTerms(product));
  return names.some((name) =>
    productNameForms(name).some((form) => terms.has(form)),
  );
}

/**
 * Finds the product, other than `excludeId`, already using any of the supplied
 * names. The editor uses this to offer a merge instead of refusing a rename
 * with a duplicate-name error.
 */
export function findDuplicateProductForNames(
  products: readonly Product[],
  excludeId: string | null | undefined,
  names: readonly (string | null | undefined)[],
): Product | undefined {
  const cleaned = names.filter(
    (name): name is string => typeof name === 'string' && name.trim().length > 0,
  );
  if (cleaned.length === 0) return undefined;
  return products.find(
    (product) => product.id !== excludeId && productMatchesAnyName(product, cleaned),
  );
}

/** Seeded products carry English and Arabic names; user products keep their free-text name. */
export function productDisplayName(product: Product, language: Language = 'en'): string {
  if (language === 'ar') return product.nameAr || product.name;
  return product.nameEn || product.name;
}

export type ProductSort = 'name' | 'recent';

export function filterProducts(
  products: readonly Product[],
  query: string,
  categoryId: string | null,
  sort: ProductSort,
  language: Language = 'en',
): Product[] {
  const active = products.filter((product) => product.isActive);
  const inCategory = categoryId ? active.filter((product) => product.categoryId === categoryId) : active;
  const matched = searchProducts(inCategory, query);
  // Resolve each display name once instead of inside every comparison.
  const keyed = matched.map((product) => ({ product, name: productDisplayName(product, language) }));
  keyed.sort((a, b) => {
    if (sort === 'recent') {
      return (
        (b.product.lastPurchasedAt ?? 0) - (a.product.lastPurchasedAt ?? 0) || compareText(a.name, b.name)
      );
    }
    return compareText(a.name, b.name);
  });
  return keyed.map((entry) => entry.product);
}

/** Products the user pinned in the catalog, in the same order as the catalog. */
export function favoriteProducts(
  products: readonly Product[],
  options: { categoryId?: string | null; language?: Language } = {},
): Product[] {
  const { categoryId, language = 'en' } = options;
  return filterProducts(products, '', categoryId ?? null, 'name', language)
    .filter((product) => product.isFavorite);
}

export function suggestProducts(
  products: readonly Product[],
  options: { categoryId?: string | null; limit?: number; query?: string; language?: Language } = {},
): Product[] {
  const { categoryId, limit = 6, query = '', language = 'en' } = options;
  const matches = createQueryMatcher(query);
  return products
    .filter((product) => product.isActive)
    .filter((product) => !categoryId || product.categoryId === categoryId)
    .filter((product) => matches(productSearchTerms(product)))
    .sort((a, b) =>
      b.purchaseCount - a.purchaseCount ||
      (b.lastPurchasedAt ?? 0) - (a.lastPurchasedAt ?? 0) ||
      compareText(productDisplayName(a, language), productDisplayName(b, language)),
    )
    .slice(0, limit);
}
