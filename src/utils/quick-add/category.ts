import { ARABIC_FILLER_WORDS, CATEGORY_KEYWORDS, CategoryMention, FALLBACK_CATEGORY, FILLER_WORDS, NON_LETTER_BEFORE, NOT_LETTER_AFTER, PREPOSITION_PRICE_REGEX, QUANTITY_REGEX, UNIT_BY_ALIAS, UNIT_WORD_REGEX, Word, escapePattern } from './vocabulary';
import { normalizeInput } from './text';
import { applyFractions, extractNotes } from './segments';
import { isBoundaryWord, isEnglishIndicator, isIndicator, isUnitWord, tokenize, wordKey } from './words';
import { categoryKeyVariants, defaultCategoryKeyIndex } from '../categoryMatch';
import { canonicalizeProductName } from '../productSynonyms';
import { normalizeText } from '../search';

export function readCategoryPhrase(
  words: readonly Word[],
  startIndex: number,
): { count: number; newCount: number } | null {
  if (startIndex >= words.length) return null;
  // The next word is another indicator or filler ("من قسم …"): let the loop
  // advance to that indicator instead of absorbing it into the category name.
  if (isBoundaryWord(words[startIndex]!)) return null;
  let count = 0;
  for (let index = startIndex; index < words.length && count < 4; index += 1) {
    const word = words[index]!;
    const previous = index > startIndex ? words[index - 1]! : undefined;
    if (previous) {
      // A masked price/quantity leaves a visible gap; it marks the boundary.
      if (word.start - previous.end > 1) break;
      if (isBoundaryWord(word)) break;
    }
    count += 1;
  }
  if (count === 0) return null;
  return { count, newCount: Math.min(count, 3) };
}

export function matchKnownCategoryPhrase(
  words: readonly Word[],
  startIndex: number,
  maxCount: number,
): { id: string; count: number } | null {
  const index = defaultCategoryKeyIndex();
  for (let count = Math.min(maxCount, words.length - startIndex); count >= 1; count -= 1) {
    const slice = words.slice(startIndex, startIndex + count);
    if (slice.length !== count) continue;
    const contiguous = slice.every(
      (word, position) => position === 0 || word.start - slice[position - 1]!.end <= 1,
    );
    if (!contiguous) continue;
    const phrase = slice.map((word) => word.bare).join(' ');
    for (const variant of categoryKeyVariants(phrase)) {
      const id = index.get(variant);
      if (id) return { id, count };
    }
  }
  return null;
}

export function matchKnownCategoryName(name: string): string | undefined {
  const index = defaultCategoryKeyIndex();
  for (const variant of categoryKeyVariants(name)) {
    const id = index.get(variant);
    if (id) return id;
  }
  return undefined;
}

export function isUsableCategoryName(name: string): boolean {
  const trimmed = name.trim();
  if (trimmed.length < 2) return false;
  if (/\d/.test(trimmed)) return false;
  if (!/[\p{L}]/u.test(trimmed)) return false;
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 3) return false;
  const key = categoryKeyVariants(trimmed);
  if (key.some((variant) => UNIT_BY_ALIAS.has(variant))) return false;
  return true;
}

export function hasItemDetails(value: string): boolean {
  const text = normalizeInput(extractNotes(value).text);
  if (!text) return false;
  if (QUANTITY_REGEX.test(applyFractions(text))) return true;
  if (UNIT_WORD_REGEX.test(applyFractions(text))) return true;
  if (PREPOSITION_PRICE_REGEX.test(text)) return true;
  return false;
}

/**
 * Finds an explicit category and the exact span it occupies.
 *
 * It supports the forms from the specification:
 *   - `من الخضار`, `قسم الخضار`, `فئة الخضار`, `تصنيف الخضار`
 *   - `المنظفات: ...`
 *   - category first: `البقالة ٣ أكياس مكرونة`
 *
 * Only a recognized built-in alias or an unmistakable indicator creates a
 * category, so ordinary product names are never turned into categories.
 */
export function extractCategory(text: string, masked: string): CategoryMention | undefined {
  const words = tokenize(masked);

  // 1. Indicator followed by a category phrase.
  for (let index = 0; index < words.length; index += 1) {
    const word = words[index]!;
    if (!isIndicator(word)) continue;
    const phrase = readCategoryPhrase(words, index + 1);
    if (!phrase) continue;

    const known = matchKnownCategoryPhrase(words, index + 1, phrase.count);
    if (known) {
      const startWord = words[index + 1]!;
      const endWord = words[index + known.count]!;
      return {
        id: known.id,
        name: text.slice(startWord.start, endWord.end).trim(),
        span: { start: word.start, end: endWord.end },
      };
    }

    // English "from"/"category" only accepts a known category name; creating a
    // category from free English prose would be too eager.
    if (isEnglishIndicator(word)) continue;

    const nameWords = words.slice(index + 1, index + 1 + phrase.newCount);
    if (nameWords.length === 0) continue;
    const name = text.slice(nameWords[0]!.start, nameWords[nameWords.length - 1]!.end).trim();
    if (!isUsableCategoryName(name)) continue;
    return {
      name,
      span: { start: word.start, end: nameWords[nameWords.length - 1]!.end },
    };
  }

  // 2. `Category: product …`
  const colon = /^\s*([^:：]{2,40})\s*[:：]/.exec(masked);
  if (colon) {
    const name = colon[1]!.trim();
    const leadingSpace = colon[0].length - colon[0].trimStart().length;
    const span = { start: leadingSpace, end: colon[0].length };
    const known = matchKnownCategoryName(name);
    if (known) return { id: known, name, span };
    const after = masked.slice(colon[0].length);
    if (isUsableCategoryName(name) && name.split(/\s+/).length <= 3 && hasItemDetails(after)) {
      return { name, span };
    }
  }

  // 3. Category first without an indicator: `البقالة ٣ أكياس مكرونة`.
  // Require a product word after the quantity, otherwise "لحوم ٢ كيلو" (a
  // product with a quantity) would be mistaken for a category declaration.
  const knownLeading = matchKnownCategoryPhrase(words, 0, 4);
  if (knownLeading) {
    const next = words[knownLeading.count];
    const nextIsQuantity =
      next &&
      (/\d/.test(next.bare) ||
        isUnitWord(next) ||
        wordKey(next).some((key) => ['نص', 'نصف', 'نصفه', 'ربع'].includes(key)));
    if (nextIsQuantity) {
      const quantityHasProduct = (() => {
        const after = words.slice(knownLeading.count);
        if (after.length === 0) return false;
        const first = after[0]!;
        if (/\d/.test(first.bare)) {
          // digit + unit + product
          return after.length >= 3 && isUnitWord(after[1]!);
        }
        // unit + product
        return after.length >= 2 && isUnitWord(first);
      })();
      if (quantityHasProduct) {
        const endWord = words[knownLeading.count - 1]!;
        return {
          id: knownLeading.id,
          name: text.slice(words[0]!.start, endWord.end).trim(),
          span: { start: words[0]!.start, end: endWord.end },
        };
      }
    }
  }

  return undefined;
}

export function stripFiller(value: string): string {
  let text = value;
  for (const word of FILLER_WORDS) {
    text = text.replace(new RegExp(`\\b${escapePattern(word)}\\b`, 'giu'), ' ');
  }
  for (const word of ARABIC_FILLER_WORDS) {
    text = text.replace(
      new RegExp(`${NON_LETTER_BEFORE}${escapePattern(word)}${NOT_LETTER_AFTER}`, 'gu'),
      ' ',
    );
  }
  // Remaining standalone Arabic prepositions/currency abbreviations.
  text = text.replace(
    new RegExp(`${NON_LETTER_BEFORE}(?:ب|ج|جنيه|جنية|ريال|دولار)${NOT_LETTER_AFTER}`, 'gu'),
    ' ',
  );
  return text
    .replace(/[.,;:!?،؛\-–—]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function displayName(value: string): string {
  const trimmed = value.replace(/^["'“”«»]+|["'“”«»]+$/g, '').trim();
  if (/^[a-z]/.test(trimmed)) {
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  }
  return trimmed;
}

export const ARABIC_WORD_PREFIXES = ['وال', 'بال', 'كال', 'فال', 'لل', 'ال'];

/** "اللحوم" and "لحوم" are the same word; "للشعر" and "شعر" too. */
export function categoryWordKey(word: string): string {
  for (const prefix of ARABIC_WORD_PREFIXES) {
    if (word.startsWith(prefix) && word.length - prefix.length >= 3) {
      return word.slice(prefix.length);
    }
  }
  return word;
}

export function categoryNameWords(value: string): string[] {
  return normalizeText(value)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map(categoryWordKey);
}

/**
 * The category a product name clearly points to, or undefined when no keyword
 * matches.
 *
 * Matching is per whole word and the earliest word wins, so a qualifier cannot
 * drag a product into the wrong category: "جبنة رومي" is dairy because "جبنة"
 * comes first, even though "رومي" (turkey) is a meat keyword. A longer phrase
 * wins over a shorter one at the same position.
 */
export function keywordCategoryId(name: string): string | undefined {
  // Correct common product-name variants ("توم" → "ثوم", "لمون" → "ليمون")
  // before scanning keywords so an unknown variant still lands in the right aisle.
  const words = categoryNameWords(canonicalizeProductName(name));
  if (words.length === 0) return undefined;

  let best: { id: string; position: number; length: number } | undefined;
  for (const category of CATEGORY_KEYWORDS) {
    for (const keyword of category.words) {
      const parts = categoryNameWords(keyword);
      if (parts.length === 0 || parts.length > words.length) continue;
      for (let start = 0; start + parts.length <= words.length; start += 1) {
        if (!parts.every((part, offset) => words[start + offset] === part)) continue;
        const candidate = { id: category.id, position: start, length: parts.join(' ').length };
        if (
          !best ||
          candidate.position < best.position ||
          (candidate.position === best.position && candidate.length > best.length)
        ) {
          best = candidate;
        }
      }
    }
  }
  return best?.id;
}

/** Picks the category for a product name, falling back to the default. */
export function inferCategory(name: string): string {
  return keywordCategoryId(name) ?? FALLBACK_CATEGORY;
}
