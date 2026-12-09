import type { Category, Product, QuantityUnit } from '@/types';
import { defaultCategoryIdForMention, findCategoryByMention } from '@/utils/categoryMatch';
import type { ParsedQuickAddEntry, QuickAddDraft } from '@/utils/quickAdd';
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
 * A light plural fold for English and Arabic, so "Tomatoes" reuses the seeded
 * "Tomato" and "بيضة" reuses "بيض" without pulling in a fuzzy-matching
 * dependency. Arabic names are already normalized by `normalizeText`.
 */
function singularize(value: string): string {
  if (/^[a-z0-9 ]+$/.test(value) && value.length > 3) {
    if (value.endsWith('es')) return value.slice(0, -2);
    if (value.endsWith('s')) return value.slice(0, -1);
  }
  if (/^[\u0600-\u06FF ]+$/.test(value) && value.length > 3) {
    if (value.endsWith('ات')) return value.slice(0, -2);
    if (value.endsWith('ين')) return value.slice(0, -2);
    if (value.endsWith('ه')) return value.slice(0, -1);
  }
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

export interface ProductSuggestion {
  id: string;
  name: string;
  unit: QuantityUnit;
  /** What the family paid the last time, in minor units. */
  lastPriceMinor?: number;
}

/**
 * Ranks catalogue products for the suggestion strip under the input.
 *
 * Exact name first, then a name that starts with what was typed, then one that
 * contains it; ties go to the product bought most often. It is the same folding
 * the parser uses, so "طماطم" finds "الطماطم" and "Tomatoes" finds "Tomato".
 */
export function suggestProducts(
  products: readonly Product[],
  query: string,
  limit = 3,
): ProductSuggestion[] {
  const target = normalizeText(query).trim();
  if (target.length < 2) return [];
  // "الطماطم" and "طماطم" are the same word to a shopper, so both are tried.
  const targets = [target, target.replace(/^ال(?=.{3,})/, '')].filter(
    (value, index, all) => value.length >= 2 && all.indexOf(value) === index,
  );

  const scored: { product: Product; score: number }[] = [];
  for (const product of products) {
    if (product.isActive === false) continue;
    let best = Number.POSITIVE_INFINITY;
    for (const term of productTerms(product)) {
      for (const needle of targets) {
        if (term === needle) best = Math.min(best, 0);
        else if (term.startsWith(needle)) best = Math.min(best, 1);
        else if (term.includes(needle)) best = Math.min(best, 2);
      }
    }
    if (Number.isFinite(best)) scored.push({ product, score: best });
  }

  scored.sort(
    (a, b) =>
      a.score - b.score ||
      (b.product.purchaseCount ?? 0) - (a.product.purchaseCount ?? 0) ||
      a.product.name.localeCompare(b.product.name),
  );

  const seen = new Set<string>();
  const suggestions: ProductSuggestion[] = [];
  for (const { product } of scored) {
    const key = normalizeText(product.name);
    if (seen.has(key)) continue;
    seen.add(key);
    suggestions.push({
      id: product.id,
      name: product.name,
      unit: product.defaultUnit,
      lastPriceMinor: product.lastKnownPriceMinor,
    });
    if (suggestions.length >= limit) break;
  }
  return suggestions;
}

/**
 * Turns one parsed line plus a chosen suggestion into the draft the preview
 * editor already knows how to serialize, so accepting a suggestion and editing
 * a row write the same canonical text.
 */
export function suggestionDraft(
  entry: ParsedQuickAddEntry,
  suggestion: ProductSuggestion,
): QuickAddDraft {
  return {
    name: suggestion.name,
    note: entry.note,
    quantity: entry.quantity,
    unit: entry.unitExplicit ? entry.unit : suggestion.unit,
    totalPriceMinor: entry.totalPriceMinor,
    categoryName: entry.category?.name,
  };
}

export interface ResolvedQuickAddEntry extends ParsedQuickAddEntry {
  productId?: string;
  /** Catalog category when the product exists, otherwise the inferred one. */
  categoryId: string;
  /** Inherits the product's default unit when the user did not type one. */
  unit: QuantityUnit;
  /** True when the typed category does not exist and will be created on save. */
  categoryIsNew?: boolean;
}

/**
 * The single source of truth for the preview and the write path.
 *
 * An explicit category mention always wins for the item (a product's own
 * category is never rewritten), while an entry without a category inherits the
 * matched product's category, exactly like the manual add-item form.
 */
export function resolveQuickAddEntries(
  products: readonly Product[],
  entries: readonly ParsedQuickAddEntry[],
  categories: readonly Category[] = [],
): ResolvedQuickAddEntry[] {
  return entries.map((entry) => {
    const product = findMatchingProduct(products, entry.name);
    const unit = entry.unitExplicit || !product ? entry.unit : product.defaultUnit;

    if (!entry.category) {
      return {
        ...entry,
        productId: product?.id,
        categoryId: product?.categoryId ?? entry.categoryId,
        unit,
      };
    }

    const match = findCategoryByMention(categories, entry.category.name);
    if (match) {
      return {
        ...entry,
        productId: product?.id,
        categoryId: match.id,
        category: { id: match.id, name: match.nameAr || match.name, isNew: false },
        categoryIsNew: false,
        unit,
      };
    }

    // A built-in mention can resolve even before the category list has loaded,
    // so the preview never promises to create a category that already exists.
    const defaultId = defaultCategoryIdForMention(entry.category.name);
    if (defaultId) {
      return {
        ...entry,
        productId: product?.id,
        categoryId: defaultId,
        category: { id: defaultId, name: entry.category.name, isNew: false },
        categoryIsNew: false,
        unit,
      };
    }

    return {
      ...entry,
      productId: product?.id,
      // The final id is assigned by the repository when it creates the category;
      // until then the product category keeps the preview readable.
      categoryId: product?.categoryId ?? entry.categoryId,
      category: { ...entry.category, isNew: true },
      categoryIsNew: true,
      unit,
    };
  });
}
