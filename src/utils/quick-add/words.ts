import { ARABIC_FILLER_WORDS, CATEGORY_INDICATORS, ENGLISH_CATEGORY_INDICATORS, PRICE_PREPOSITIONS, UNIT_BY_ALIAS, Word } from './vocabulary';
import { categoryKeyVariants } from '../categoryMatch';
import { normalizeText } from '../search';

export function tokenize(value: string): Word[] {
  const words: Word[] = [];
  for (const match of value.matchAll(/\S+/g)) {
    const start = match.index ?? 0;
    const token = match[0];
    const bare = token.replace(/[.,;:!?،؛：()\[\]{}"'“”«»]+/g, '');
    if (!bare) continue;
    words.push({ value: token, bare, start, end: start + token.length });
  }
  return words;
}

export function wordKey(word: Word): string[] {
  return categoryKeyVariants(word.bare);
}

export function isIndicator(word: Word): boolean {
  return wordKey(word).some((key) => CATEGORY_INDICATORS.has(key));
}

export function isEnglishIndicator(word: Word): boolean {
  return wordKey(word).some((key) => ENGLISH_CATEGORY_INDICATORS.has(key));
}

export function isUnitWord(word: Word): boolean {
  return wordKey(word).some((key) => UNIT_BY_ALIAS.has(key));
}

export function isBoundaryWord(word: Word): boolean {
  if (/\d/.test(word.bare)) return true;
  if (isUnitWord(word)) return true;
  if (wordKey(word).some((key) => ['نص', 'نصف', 'نصفه', 'ربع'].includes(key))) return true;
  if (wordKey(word).some((key) => PRICE_PREPOSITIONS.includes(key))) return true;
  if (wordKey(word).some((key) => ARABIC_FILLER_WORDS.some((value) => normalizeText(value) === key))) {
    return true;
  }
  return false;
}

/** Reads the candidate category phrase after an indicator. */
