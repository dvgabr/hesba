import type { Category, Language, Product, QuantityUnit } from '@/types';
import { defaultCategoryIdForMention, findCategoryByMention } from '@/utils/categoryMatch';
import type { ParsedQuickAddEntry, QuickAddDraft } from '@/utils/quickAdd';
import { compareText, productDisplayName } from '@/features/products/productMatching';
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

function tailEquals(a: string, ai: number, b: string, bi: number): boolean {
  if (a.length - ai !== b.length - bi) return false;
  for (; ai < a.length; ai += 1, bi += 1) {
    if (a.charCodeAt(ai) !== b.charCodeAt(bi)) return false;
  }
  return true;
}

/**
 * True when `a` and `b` differ by at most one insertion, deletion or
 * substitution (Levenshtein distance <= 1). Linear time and allocation-free, so
 * scanning a large catalogue for a typo stays cheap; the full edit-distance
 * matrix it replaces was the slowest part of matching an unknown name.
 */
function withinOneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  const shortest = Math.min(a.length, b.length);
  let i = 0;
  while (i < shortest && a.charCodeAt(i) === b.charCodeAt(i)) i += 1;
  if (i === a.length && i === b.length) return true;
  if (a.length === b.length) return tailEquals(a, i + 1, b, i + 1); // substitution
  return a.length > b.length ? tailEquals(a, i + 1, b, i) : tailEquals(a, i, b, i + 1);
}

// Latin and Arabic names (already folded by normalizeText) of 5+ characters.
const TYPO_CANDIDATE = /^[a-z0-9\u0621-\u064A ]{5,}$/;

/**
 * A lookup index over the catalog, built once per batch instead of re-scanning
 * (and re-normalizing) every product for every typed line.
 *
 * Matching rules are unchanged and keep the catalog order as the tie-break:
 *  1. an exact normalized name wins;
 *  2. otherwise a plural/singular fold of the same name;
 *  3. otherwise a one-letter typo, but only when exactly one product is that
 *     close (it never guesses between two).
 */
export interface ProductMatcher {
  find(name: string): Product | undefined;
  /** Makes a product created mid-batch visible to the lines after it. */
  add(product: Product): void;
}

export function createProductMatcher(products: readonly Product[]): ProductMatcher {
  const exact = new Map<string, Product>();
  const singular = new Map<string, Product>();
  const typoEntries: { candidate: string; product: Product }[] = [];

  const add = (product: Product) => {
    for (const term of productTerms(product)) {
      if (!exact.has(term)) exact.set(term, product);
      const folded = singularize(term);
      if (!singular.has(folded)) singular.set(folded, product);
      if (TYPO_CANDIDATE.test(folded)) typoEntries.push({ candidate: folded, product });
    }
  };
  for (const product of products) add(product);

  const findTypoMatch = (folded: string): Product | undefined => {
    if (!TYPO_CANDIDATE.test(folded)) return undefined;
    let match: Product | undefined;
    for (const entry of typoEntries) {
      if (entry.product === match) continue;
      if (!withinOneEdit(folded, entry.candidate)) continue;
      // A second, different product this close means the typo is ambiguous.
      if (match) return undefined;
      match = entry.product;
    }
    return match;
  };

  return {
    add,
    find(name: string) {
      const target = normalizeText(name);
      if (!target) return undefined;
      const direct = exact.get(target);
      if (direct) return direct;
      const folded = singularize(target);
      return singular.get(folded) ?? findTypoMatch(folded);
    },
  };
}

export function findMatchingProduct(
  products: readonly Product[],
  name: string,
): Product | undefined {
  return createProductMatcher(products).find(name);
}

export interface ProductSuggestion {
  id: string;
  name: string;
  unit: QuantityUnit;
  /** What the family paid the last time, in minor units. */
  lastPriceMinor?: number;
  /** True when the match was a singular/plural fold or a one-letter typo fix. */
  corrected?: boolean;
}

function suggestionName(product: Product, query: string, language: Language): string {
  const hasArabic = /[\u0600-\u06FF]/.test(query);
  const hasLatin = /[A-Za-z]/.test(query);
  // Keep the script the shopper is typing in, then fall back to the UI language.
  if (hasArabic && product.nameAr) return product.nameAr;
  if (hasLatin && product.nameEn) return product.nameEn;
  return productDisplayName(product, language);
}

/**
 * Ranks catalogue products for the suggestion strip under the input.
 *
 * Exact name first, then a name that starts with what was typed, then one that
 * contains it, then a singular/plural fold or a one-letter typo; ties go to the
 * product bought most often. It is the same folding the parser uses, so
 * "طماطم" finds "الطماطم", "Tomatoes" finds "Tomato" and "Tomoto" is offered as
 * a spelling correction.
 */
export function suggestProductsForText(
  products: readonly Product[],
  query: string,
  limit = 3,
  language: Language = 'en',
): ProductSuggestion[] {
  const target = normalizeText(query).trim();
  if (target.length < 2) return [];
  // "الطماطم" and "طماطم" are the same word to a shopper, so both are tried.
  const targets = [target, target.replace(/^ال(?=.{3,})/, '')].filter(
    (value, index, all) => value.length >= 2 && all.indexOf(value) === index,
  );
  const singularTargets = targets.map(singularize);

  const scored: { product: Product; score: number }[] = [];
  for (const product of products) {
    if (product.isActive === false) continue;
    let best = Number.POSITIVE_INFINITY;
    for (const term of productTerms(product)) {
      const singularTerm = singularize(term);
      for (let index = 0; index < targets.length; index += 1) {
        const needle = targets[index]!;
        const singularNeedle = singularTargets[index]!;
        if (term === needle) best = Math.min(best, 0);
        else if (term.startsWith(needle)) best = Math.min(best, 1);
        else if (term.includes(needle)) best = Math.min(best, 2);
        else if (
          singularTerm === singularNeedle ||
          (TYPO_CANDIDATE.test(singularTerm) &&
            TYPO_CANDIDATE.test(singularNeedle) &&
            withinOneEdit(singularTerm, singularNeedle))
        ) {
          best = Math.min(best, 3);
        }
      }
    }
    if (Number.isFinite(best)) scored.push({ product, score: best });
  }

  scored.sort(
    (a, b) =>
      a.score - b.score ||
      (b.product.purchaseCount ?? 0) - (a.product.purchaseCount ?? 0) ||
      compareText(a.product.name, b.product.name),
  );

  const seen = new Set<string>();
  const suggestions: ProductSuggestion[] = [];
  for (const { product, score } of scored) {
    const name = suggestionName(product, query, language);
    const key = normalizeText(name);
    if (seen.has(key)) continue;
    seen.add(key);
    suggestions.push({
      id: product.id,
      name,
      unit: product.defaultUnit,
      lastPriceMinor: product.lastKnownPriceMinor,
      ...(score >= 3 ? { corrected: true } : {}),
    });
    if (suggestions.length >= limit) break;
  }
  return suggestions;
}

/**
 * Suggestions for a free-text product name field. The exact product is hidden
 * (it is already chosen), while partial names and spelling corrections remain
 * available as one-tap chips.
 */
export function suggestQuickAddProducts(
  products: readonly Product[],
  query: string,
  language: Language = 'en',
  limit = 4,
): ProductSuggestion[] {
  const target = normalizeText(query).trim();
  if (target.length < 2) return [];
  return suggestProductsForText(products, query, limit + 1, language)
    .filter((suggestion) => normalizeText(suggestion.name) !== target)
    .slice(0, limit);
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
  /** The typed name when it was auto-corrected to the catalogue spelling. */
  correctedFrom?: string;
}

/**
 * Uses the catalogue spelling for a matched product while keeping the script
 * the shopper typed: Arabic for Arabic input, English for English input.
 */
function productNaming(
  product: Product,
  typedName: string,
): { name: string; correctedFrom?: string } {
  const hasArabic = /[\u0600-\u06FF]/.test(typedName);
  const hasLatin = /[A-Za-z]/.test(typedName);
  const canonical =
    (hasArabic ? product.nameAr : hasLatin ? product.nameEn : undefined) ?? product.name;
  return normalizeText(canonical) === normalizeText(typedName)
    ? { name: canonical }
    : { name: canonical, correctedFrom: typedName };
}

/**
 * The single source of truth for the preview and the write path.
 *
 * An explicit category mention always wins for the item (a product's own
 * category is never rewritten), while an entry without a category inherits the
 * matched product's category, exactly like the manual add-item form. A matched
 * product's catalogue spelling also auto-corrects typos, plurals and casing.
 */
export function resolveQuickAddEntries(
  products: readonly Product[],
  entries: readonly ParsedQuickAddEntry[],
  categories: readonly Category[] = [],
): ResolvedQuickAddEntry[] {
  const matcher = createProductMatcher(products);
  return entries.map((entry) => {
    const product = matcher.find(entry.name);
    const naming = product ? productNaming(product, entry.name) : { name: entry.name };
    const unit = entry.unitExplicit || !product ? entry.unit : product.defaultUnit;

    if (!entry.category) {
      return {
        ...entry,
        ...naming,
        productId: product?.id,
        categoryId: product?.categoryId ?? entry.categoryId,
        unit,
      };
    }

    const match = findCategoryByMention(categories, entry.category.name);
    if (match) {
      return {
        ...entry,
        ...naming,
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
        ...naming,
        productId: product?.id,
        categoryId: defaultId,
        category: { id: defaultId, name: entry.category.name, isNew: false },
        categoryIsNew: false,
        unit,
      };
    }

    return {
      ...entry,
      ...naming,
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
