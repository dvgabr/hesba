import type { Product, QuantityUnit } from '@/types';
import type { ParsedQuickAddEntry } from '@/utils/quickAdd';
import { normalizeText } from '@/utils/search';

/** Every name a product can be recognized by, normalized for comparison. */
function productTerms(product: Product): string[] {
  return [...new Set(
    [product.name, product.nameEn, product.nameAr, ...(product.normalizedNames ?? [])]
      .filter((value): value is string => typeof value === 'string' && value.length > 0)
      .map(normalizeText),
  )];
}

/**
 * A light English plural fold. It lets "Tomatoes" reuse the seeded "Tomato"
 * product without pulling in a fuzzy-matching dependency; Arabic names are
 * already normalized by `normalizeText`.
 */
function singularize(value: string): string {
  if (!/^[a-z0-9 ]+$/.test(value) || value.length <= 3) return value;
  if (value.endsWith('es')) return value.slice(0, -2);
  if (value.endsWith('s')) return value.slice(0, -1);
  return value;
}

/** Edit distance with a small cap so very different names skip the matrix. */
function editDistance(a: string, b: string, max = 1): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current.push(
        Math.min(
          (previous[j] ?? 0) + 1,
          (current[j - 1] ?? 0) + 1,
          (previous[j - 1] ?? 0) + cost,
        ),
      );
    }
    previous = current;
  }
  return previous[b.length] ?? max + 1;
}

/**
 * Conservatively reuses a product for a one-letter typo (`tomoto` → `Tomato`).
 * It only applies to reasonably long ASCII names and refuses to guess when two
 * catalog products are equally close.
 */
function findTypoMatch(products: readonly Product[], folded: string): Product | undefined {
  if (!/^[a-z0-9 ]{5,}$/.test(folded)) return undefined;
  const candidates = products.filter((product) =>
    productTerms(product).some((term) => {
      const candidate = singularize(term);
      return /^[a-z0-9 ]{5,}$/.test(candidate) && editDistance(folded, candidate) <= 1;
    }),
  );
  return candidates.length === 1 ? candidates[0] : undefined;
}

export function findMatchingProduct(
  products: readonly Product[],
  name: string,
): Product | undefined {
  const target = normalizeText(name);
  if (!target) return undefined;
  const exact = products.find((product) => productTerms(product).includes(target));
  if (exact) return exact;
  const folded = singularize(target);
  const plural = products.find((product) =>
    productTerms(product).some((term) => singularize(term) === folded),
  );
  if (plural) return plural;
  return findTypoMatch(products, folded);
}

export interface ResolvedQuickAddEntry extends ParsedQuickAddEntry {
  productId?: string;
  /** Catalog category when the product exists, otherwise the inferred one. */
  categoryId: string;
  /** Inherits the product's default unit when the user did not type one. */
  unit: QuantityUnit;
}

/** The single source of truth for the preview and the write path. */
export function resolveQuickAddEntries(
  products: readonly Product[],
  entries: readonly ParsedQuickAddEntry[],
): ResolvedQuickAddEntry[] {
  return entries.map((entry) => {
    const product = findMatchingProduct(products, entry.name);
    return {
      ...entry,
      productId: product?.id,
      categoryId: product?.categoryId ?? entry.categoryId,
      unit: entry.unitExplicit || !product ? entry.unit : product.defaultUnit,
    };
  });
}
