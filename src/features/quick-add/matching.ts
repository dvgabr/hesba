import type { Category, Language, Product, QuantityUnit } from '@/types';
import { DEFAULT_CATEGORIES, DEFAULT_CATEGORY_ALIASES } from '@/constants/categories';
import {
  categoryKeyVariants,
  defaultCategoryIdForMention,
  findCategoryByMention,
} from '@/utils/categoryMatch';
import type { ParsedQuickAddEntry, QuickAddDraft } from '@/utils/quickAdd';
import { keywordCategoryId } from '@/utils/quick-add/category';
import { compareText, productDisplayName } from '@/features/products/productMatching';
import {
  productNameForms,
  productNameQueryVariants,
  rawProductNameVariants,
} from '@/utils/productSynonyms';
import { normalizeText } from '@/utils/search';

/**
 * Every name a product can be recognized by, normalized for comparison:
 * primary names, bilingual names, stored aliases, manual synonyms and the
 * synonym-corrected spelling of each.
 */
function productTerms(product: Product): string[] {
  const terms = new Set<string>();
  for (const value of [
    product.name,
    product.nameEn,
    product.nameAr,
    ...(product.normalizedNames ?? []),
    ...(product.synonyms ?? []),
  ]) {
    if (typeof value !== 'string' || value.length === 0) continue;
    for (const form of productNameForms(value)) terms.add(form);
  }
  return [...terms];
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
 * Matching rules keep the catalog order as the tie-break:
 *  1. an exact normalized name or manual synonym wins;
 *  2. otherwise the synonym-corrected spelling ("توم" → "ثوم", "لمون" →
 *     "ليمون") matches an exact name;
 *  3. otherwise a plural/singular fold of the same name;
 *  4. otherwise a one-letter typo, but only when exactly one product is that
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
      const forms = productNameForms(name);
      if (forms.length === 0) return undefined;
      // Raw spelling first (including manual synonyms), then the synonym-
      // corrected spelling, so a user-created exact name beats an alias match.
      for (const form of forms) {
        const direct = exact.get(form);
        if (direct) return direct;
      }
      for (const form of forms) {
        const folded = singularize(form);
        const found = singular.get(folded);
        if (found) return found;
      }
      for (const form of forms) {
        const typo = findTypoMatch(singularize(form));
        if (typo) return typo;
      }
      return undefined;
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
  /** The catalogue category the product belongs to, for auto-selecting it. */
  categoryId?: string;
  /** What the family paid the last time, in minor units. */
  lastPriceMinor?: number;
  /** True when the match was a singular/plural fold, typo, synonym or alias correction. */
  corrected?: boolean;
}

export interface CategorySuggestion {
  id: string;
  name: string;
  icon: string;
  color: string;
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
  // "الطماطم", "طماطم", "لمون" and "ليمون" are tried together: raw spellings
  // first (never flagged as a correction), then synonym-corrected spellings.
  const variants = productNameQueryVariants(query);
  if (variants.length === 0) return [];
  const variantData = variants.map((variant) => ({
    ...variant,
    singularValue: singularize(variant.value),
  }));

  const scored: { product: Product; score: number; corrected: boolean }[] = [];
  for (const product of products) {
    if (product.isActive === false) continue;
    const primary = new Set<string>();
    for (const value of [product.name, product.nameEn, product.nameAr]) {
      if (typeof value !== 'string' || value.length === 0) continue;
      for (const form of rawProductNameVariants(value)) primary.add(form);
    }

    let best = Number.POSITIVE_INFINITY;
    let bestCorrected = false;
    for (const term of productTerms(product)) {
      const singularTerm = singularize(term);
      for (const variant of variantData) {
        const needle = variant.value;
        let score = Number.POSITIVE_INFINITY;
        if (term === needle) score = 0;
        else if (term.startsWith(needle)) score = 1;
        else if (term.includes(needle)) score = 2;
        else if (
          singularTerm === variant.singularValue ||
          (TYPO_CANDIDATE.test(singularTerm) &&
            TYPO_CANDIDATE.test(variant.singularValue) &&
            withinOneEdit(singularTerm, variant.singularValue))
        ) {
          score = 3;
        }
        if (!Number.isFinite(score)) continue;
        const corrected =
          variant.canonicallyCorrected || score >= 3 || !primary.has(term);
        if (score < best || (score === best && bestCorrected && !corrected)) {
          best = score;
          bestCorrected = corrected;
        }
      }
    }
    if (Number.isFinite(best)) {
      scored.push({ product, score: best, corrected: bestCorrected });
    }
  }

  scored.sort(
    (a, b) =>
      a.score - b.score ||
      Number(a.corrected) - Number(b.corrected) ||
      (b.product.purchaseCount ?? 0) - (a.product.purchaseCount ?? 0) ||
      compareText(a.product.name, b.product.name),
  );

  const seen = new Set<string>();
  const suggestions: ProductSuggestion[] = [];
  for (const { product, corrected } of scored) {
    const name = suggestionName(product, query, language);
    const key = normalizeText(name);
    if (seen.has(key)) continue;
    seen.add(key);
    suggestions.push({
      id: product.id,
      name,
      unit: product.defaultUnit,
      categoryId: product.categoryId,
      lastPriceMinor: product.lastKnownPriceMinor,
      ...(corrected ? { corrected: true } : {}),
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

const defaultAliasesById = new Map(
  DEFAULT_CATEGORY_ALIASES.map((alias) => [alias.id, alias.names]),
);

function localizedCategoryName(
  category: Pick<Category, 'name' | 'nameEn' | 'nameAr'>,
  language: Language,
): string {
  if (language === 'ar') return category.nameAr || category.name || category.nameEn || '';
  return category.nameEn || category.name || category.nameAr || '';
}

function toCategorySuggestion(category: Category, language: Language): CategorySuggestion {
  return {
    id: category.id,
    name: localizedCategoryName(category, language),
    icon: category.icon,
    color: category.color,
  };
}

function categoryTerms(category: Category): string[] {
  const names = [
    category.name,
    category.nameEn,
    category.nameAr,
    ...(defaultAliasesById.get(category.id) ?? []),
  ].filter((value): value is string => typeof value === 'string' && value.trim().length > 0);
  const variants = new Set<string>();
  for (const name of names) {
    for (const variant of categoryKeyVariants(name)) variants.add(variant);
  }
  return [...variants];
}

/**
 * Finds existing categories for a free-text category field, including the
 * built-in aliases ("المنظفات" → Household Supplies). Exact names, prefixes and
 * substrings rank first, then a one-letter typo.
 */
export function suggestQuickAddCategories(
  categories: readonly Category[],
  query: string,
  language: Language = 'en',
  limit = 4,
): CategorySuggestion[] {
  const target = normalizeText(query).trim();
  if (target.length < 2) return [];
  const queryVariants = categoryKeyVariants(query);
  if (queryVariants.length === 0) return [];

  const scored: { category: Category; score: number }[] = [];
  for (const category of categories) {
    if (category.isActive === false) continue;
    let best = Number.POSITIVE_INFINITY;
    for (const term of categoryTerms(category)) {
      for (const variant of queryVariants) {
        if (term === variant) best = Math.min(best, 0);
        else if (term.startsWith(variant)) best = Math.min(best, 1);
        else if (term.includes(variant)) best = Math.min(best, 2);
        else if (
          variant.length >= 4 &&
          term.length >= 4 &&
          withinOneEdit(term, variant)
        ) {
          best = Math.min(best, 3);
        }
      }
    }
    if (Number.isFinite(best)) scored.push({ category, score: best });
  }

  scored.sort(
    (a, b) =>
      a.score - b.score ||
      compareText(
        localizedCategoryName(a.category, language),
        localizedCategoryName(b.category, language),
      ),
  );

  const seen = new Set<string>();
  const suggestions: CategorySuggestion[] = [];
  for (const { category } of scored) {
    if (seen.has(category.id)) continue;
    const name = localizedCategoryName(category, language);
    // A category already spelled exactly in the field needs no chip.
    if (normalizeText(name).trim() === target) continue;
    seen.add(category.id);
    suggestions.push({ id: category.id, name, icon: category.icon, color: category.color });
    if (suggestions.length >= limit) break;
  }
  return suggestions;
}

/** Resolves a category id to its localized suggestion shape. */
export function categorySuggestionForId(
  categories: readonly Category[],
  categoryId: string | undefined,
  language: Language = 'en',
): CategorySuggestion | undefined {
  if (!categoryId) return undefined;
  const live = categories.find(
    (category) => category.id === categoryId && category.isActive !== false,
  );
  if (live) return toCategorySuggestion(live, language);
  // Before the category list loads, the built-in defaults still name a
  // suggested category. Once loaded, a missing id means the user removed it.
  if (categories.length > 0) return undefined;
  const defaults = DEFAULT_CATEGORIES.find((category) => category.id === categoryId);
  if (!defaults) return undefined;
  return {
    id: defaults.id,
    name: language === 'ar' ? defaults.nameAr : defaults.name,
    icon: defaults.icon,
    color: defaults.color,
  };
}

/**
 * Suggests the category for a typed product name from the catalogue product it
 * matches, or from the built-in category keywords when it is not in the
 * catalogue yet.
 */
export function suggestCategoryForName(
  products: readonly Product[],
  categories: readonly Category[],
  name: string,
  language: Language = 'en',
): CategorySuggestion | undefined {
  if (normalizeText(name).trim().length < 2) return undefined;
  const product = createProductMatcher(products).find(name);
  const categoryId = product?.categoryId ?? keywordCategoryId(name);
  return categorySuggestionForId(categories, categoryId, language);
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
