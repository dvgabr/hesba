import type { Product } from '@/types';
import { matchesQuery, normalizeText, productSearchTerms, searchProducts } from '@/utils/search';

export function findDuplicateProduct(products: readonly Product[], name: string): Product | undefined {
  const normalized = normalizeText(name);
  if (!normalized) return undefined;
  return products.find((product) => productSearchTerms(product).includes(normalized));
}

/** Names are free text; whatever the user typed is the display name. */
export function productDisplayName(product: Product): string {
  return product.name;
}

export type ProductSort = 'name' | 'recent';

export function filterProducts(
  products: readonly Product[],
  query: string,
  categoryId: string | null,
  sort: ProductSort,
): Product[] {
  const active = products.filter((product) => product.isActive);
  const inCategory = categoryId ? active.filter((product) => product.categoryId === categoryId) : active;
  const matched = searchProducts(inCategory, query);
  return [...matched].sort((a, b) => {
    if (sort === 'recent') {
      return (
        (b.lastPurchasedAt ?? 0) - (a.lastPurchasedAt ?? 0) ||
        productDisplayName(a).localeCompare(productDisplayName(b))
      );
    }
    return productDisplayName(a).localeCompare(productDisplayName(b));
  });
}

export function suggestProducts(
  products: readonly Product[],
  options: { categoryId?: string | null; limit?: number; query?: string } = {},
): Product[] {
  const { categoryId, limit = 6, query = '' } = options;
  return products
    .filter((product) => product.isActive)
    .filter((product) => !categoryId || product.categoryId === categoryId)
    .filter((product) => matchesQuery(productSearchTerms(product), query))
    .sort((a, b) =>
      b.purchaseCount - a.purchaseCount ||
      (b.lastPurchasedAt ?? 0) - (a.lastPurchasedAt ?? 0) ||
      a.name.localeCompare(b.name),
    )
    .slice(0, limit);
}
