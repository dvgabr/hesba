import type { Language, Product } from '@/types';
import { matchesQuery, normalizeText, productSearchTerms, searchProducts } from '@/utils/search';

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
  return [...matched].sort((a, b) => {
    if (sort === 'recent') {
      return (
        (b.lastPurchasedAt ?? 0) - (a.lastPurchasedAt ?? 0) ||
        productDisplayName(a, language).localeCompare(productDisplayName(b, language))
      );
    }
    return productDisplayName(a, language).localeCompare(productDisplayName(b, language));
  });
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
  return products
    .filter((product) => product.isActive)
    .filter((product) => !categoryId || product.categoryId === categoryId)
    .filter((product) => matchesQuery(productSearchTerms(product), query))
    .sort((a, b) =>
      b.purchaseCount - a.purchaseCount ||
      (b.lastPurchasedAt ?? 0) - (a.lastPurchasedAt ?? 0) ||
      productDisplayName(a, language).localeCompare(productDisplayName(b, language)),
    )
    .slice(0, limit);
}
