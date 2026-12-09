import type { Language, Product } from '@/types';
import { compareText, createQueryMatcher, normalizeText, productSearchTerms, searchProducts } from '@/utils/search';

export { compareText };

export function findDuplicateProduct(products: readonly Product[], name: string): Product | undefined {
  const normalized = normalizeText(name);
  if (!normalized) return undefined;
  return products.find((product) => productSearchTerms(product).includes(normalized));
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
