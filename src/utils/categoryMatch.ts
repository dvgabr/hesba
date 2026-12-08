import type { Category } from '@/types';
import { DEFAULT_CATEGORIES, DEFAULT_CATEGORY_ALIASES } from '@/constants/categories';
import { normalizeText } from './search';

/**
 * Category matching is intentionally separate from product matching: a typed
 * category mention can be a display name, the Arabic name of a default
 * category, a household alias such as "المنظفات" for Household Supplies, or a
 * custom category the user created earlier.
 *
 * Keys are compared with the Arabic definite article removed from each word so
 * "الخضار" matches "خضار" and "الخضروات". Both spellings are kept because the
 * article is sometimes part of the word itself after letter folding
 * ("ألبان" → "البان"), so stripping it from that word would be wrong.
 */

function baseKey(value: string): string {
  return normalizeText(value)
    // "Dairy & Eggs" and "Dairy and Eggs" must land on the same key.
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripArticles(value: string): string {
  return value
    .split(' ')
    .map((word) => {
      // "والدواجن" → "دواجن"; "اللحوم" → "لحوم".
      let next = word;
      if (next.startsWith('و') && next.length > 4) next = next.slice(1);
      if (next.startsWith('ال') && next.length > 4) next = next.slice(2);
      return next;
    })
    .join(' ');
}

export function categoryKeyVariants(value: string): string[] {
  const base = baseKey(value);
  if (!base) return [];
  // Both "meat and poultry" and the ampersand-less "meat poultry" match.
  const withoutConnector = base
    .split(' ')
    .filter((word) => word !== 'and')
    .join(' ');
  const variants = new Set<string>([base]);
  if (withoutConnector) variants.add(withoutConnector);
  for (const variant of [...variants]) variants.add(stripArticles(variant));
  return [...variants];
}

let defaultIndex: Map<string, string> | null = null;

/**
 * Normalized alias → default category id. Parsing is pure and does not have the
 * live category list, so this is what lets "من الخضار" resolve even before the
 * categories load. Explicit custom mentions are resolved later against the
 * stored categories.
 */
export function defaultCategoryKeyIndex(): Map<string, string> {
  if (defaultIndex) return defaultIndex;
  const index = new Map<string, string>();
  const add = (id: string, name: string) => {
    for (const variant of categoryKeyVariants(name)) {
      if (!index.has(variant)) index.set(variant, id);
    }
  };
  for (const alias of DEFAULT_CATEGORY_ALIASES) {
    for (const name of alias.names) add(alias.id, name);
  }
  for (const category of DEFAULT_CATEGORIES) {
    add(category.id, category.name);
    add(category.id, category.nameAr);
  }
  defaultIndex = index;
  return index;
}

/** Resolves a free-text category mention against the live category list. */
export function findCategoryByMention(
  categories: readonly Category[],
  mention: string,
): Category | undefined {
  const trimmed = mention.trim();
  if (!trimmed) return undefined;

  const byId = categories.find((category) => category.id === trimmed);
  if (byId) return byId;

  const target = new Set(categoryKeyVariants(trimmed));
  if (target.size === 0) return undefined;

  for (const category of categories) {
    const terms = [
      ...categoryKeyVariants(category.name),
      ...(category.nameEn ? categoryKeyVariants(category.nameEn) : []),
      ...(category.nameAr ? categoryKeyVariants(category.nameAr) : []),
    ];
    if (terms.some((term) => target.has(term))) return category;
  }

  // Built-in aliases still work on stores whose categories were renamed or
  // imported from an older backup.
  const defaultId = defaultCategoryIdForMention(trimmed);
  if (!defaultId) return undefined;
  return categories.find((category) => category.id === defaultId);
}

/**
 * The built-in category id for a mention, independent of the live category
 * list. Used by the preview before categories finish loading so a default
 * category is never shown as "will be created".
 */
export function defaultCategoryIdForMention(mention: string): string | undefined {
  for (const variant of categoryKeyVariants(mention)) {
    const id = defaultCategoryKeyIndex().get(variant);
    if (id) return id;
  }
  return undefined;
}
