function computeNormalizedText(value: string): string {
  return value
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLocaleLowerCase('en')
    .trim();
}

/**
 * Names are normalized over and over (every keystroke re-normalizes every
 * product name), and the input set is small and repetitive, so results are
 * memoized. The cache is bounded so a long session cannot grow it forever.
 */
const NORMALIZE_CACHE_LIMIT = 4000;
const normalizeCache = new Map<string, string>();

/**
 * Normalizes a single free-text name for matching. Arabic diacritics and
 * spelling variants are handled so names typed in any script still search well.
 */
export function normalizeText(value: string): string {
  const cached = normalizeCache.get(value);
  if (cached !== undefined) return cached;
  const result = computeNormalizedText(value);
  if (normalizeCache.size >= NORMALIZE_CACHE_LIMIT) normalizeCache.clear();
  normalizeCache.set(value, result);
  return result;
}
