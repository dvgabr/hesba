import { PRODUCT_SYNONYM_GROUPS } from '@/constants/productSynonyms';
import { normalizeText } from './searchNormalize';

interface PhraseReplacement {
  from: readonly string[];
  to: readonly string[];
  /** A product's own canonical multi-word name; never rewritten by a token alias. */
  canonicalGuard?: boolean;
}

interface SynonymIndex {
  phrasesByFirst: ReadonlyMap<string, readonly PhraseReplacement[]>;
  tokens: ReadonlyMap<string, readonly string[]>;
}

function normalizePhrase(value: string): string {
  return normalizeText(value).replace(/\s+/g, ' ').trim();
}

type Script = 'arabic' | 'latin' | 'mixed' | 'other';

function scriptOf(value: string): Script {
  const hasArabic = /[\u0600-\u06FF]/.test(value);
  const hasLatin = /[a-z]/.test(value);
  if (hasArabic && hasLatin) return 'mixed';
  if (hasArabic) return 'arabic';
  if (hasLatin) return 'latin';
  return 'other';
}

/**
 * Synonym groups keep an Arabic canonical name and an English canonical name
 * for the same product. An alias should only fold onto a canonical spelling of
 * the same script, so "aubergine" becomes "eggplant" while "بتنجان" becomes
 * "باذنجان"; otherwise whichever language happened to be listed first would
 * swallow the other one.
 */
function aliasScriptMatches(canonical: Script, alias: Script): boolean {
  return (
    alias === 'other' ||
    canonical === 'other' ||
    canonical === 'mixed' ||
    alias === 'mixed' ||
    alias === canonical
  );
}

let index: SynonymIndex | null = null;

function synonymIndex(): SynonymIndex {
  if (index) return index;
  const tokens = new Map<string, readonly string[]>();
  const phraseMap = new Map<string, PhraseReplacement>();
  const canonicalForms = new Set<string>();
  const canonicalTokens = new Set<string>();

  const groups = PRODUCT_SYNONYM_GROUPS.map(([canonical, ...aliases]) => {
    const normalizedCanonical = normalizePhrase(canonical);
    return {
      to: normalizedCanonical.split(' ').filter(Boolean),
      aliases: aliases.map(normalizePhrase).filter(Boolean),
      script: scriptOf(normalizedCanonical),
    };
  }).filter((group) => group.to.length > 0);

  for (const group of groups) {
    canonicalForms.add(group.to.join(' '));
    if (group.to.length === 1) canonicalTokens.add(group.to[0]!);
  }

  // A canonical phrase must be consumed whole so a single-word alias inside it
  // (e.g. "فيتا" → "جبنة فيتا") cannot expand it twice.
  for (const group of groups) {
    if (group.to.length <= 1) continue;
    const key = group.to.join(' ');
    phraseMap.set(key, { from: group.to, to: group.to, canonicalGuard: true });
  }

  for (const group of groups) {
    const canonicalKey = group.to.join(' ');
    for (const alias of group.aliases) {
      if (alias === canonicalKey) continue;
      const from = alias.split(' ').filter(Boolean);
      if (from.length === 0) continue;
      if (!aliasScriptMatches(group.script, scriptOf(alias))) continue;
      // Never turn another product's canonical name into a synonym of this one.
      if (canonicalForms.has(alias)) continue;
      if (from.length === 1) {
        if (canonicalTokens.has(from[0]!)) continue;
        if (!tokens.has(from[0]!)) tokens.set(from[0]!, group.to);
      } else {
        const key = from.join(' ');
        if (phraseMap.has(key)) continue;
        phraseMap.set(key, { from, to: group.to });
      }
    }
  }

  const phrasesByFirst = new Map<string, PhraseReplacement[]>();
  const phrases = [...phraseMap.values()].sort(
    (a, b) =>
      b.from.length - a.from.length ||
      Number(Boolean(b.canonicalGuard)) - Number(Boolean(a.canonicalGuard)) ||
      b.from.join(' ').length - a.from.join(' ').length,
  );
  for (const phrase of phrases) {
    const first = phrase.from[0]!;
    const list = phrasesByFirst.get(first);
    if (list) list.push(phrase);
    else phrasesByFirst.set(first, [phrase]);
  }

  index = { phrasesByFirst, tokens };
  return index;
}

/** Normalized product text with whitespace collapsed, before synonym folding. */
export function normalizeProductText(value: string): string {
  return normalizeText(value).replace(/\s+/g, ' ').trim();
}

export function stripArabicArticles(value: string): string {
  return value
    .split(' ')
    .map((token) =>
      /^[\u0600-\u06FF]+$/.test(token) && token.startsWith('ال') && token.length > 3
        ? token.slice(2)
        : token,
    )
    .join(' ')
    .trim();
}

const CANONICAL_CACHE_LIMIT = 8000;
const canonicalCache = new Map<string, string>();

function computeCanonicalName(normalized: string): string {
  const { phrasesByFirst, tokens } = synonymIndex();
  const parts = normalized.split(' ');
  const output: string[] = [];

  for (let cursor = 0; cursor < parts.length; ) {
    const first = parts[cursor]!;
    const candidates = phrasesByFirst.get(first);
    if (candidates) {
      let matched = false;
      for (const phrase of candidates) {
        if (phrase.from.length > parts.length - cursor) continue;
        let same = true;
        for (let offset = 1; offset < phrase.from.length; offset += 1) {
          if (parts[cursor + offset] !== phrase.from[offset]) {
            same = false;
            break;
          }
        }
        if (!same) continue;
        output.push(...phrase.to);
        cursor += phrase.from.length;
        matched = true;
        break;
      }
      if (matched) continue;
    }

    const direct =
      tokens.get(first) ??
      (/^[\u0600-\u06FF]+$/.test(first) && first.startsWith('ال') && first.length > 3
        ? tokens.get(first.slice(2))
        : undefined);
    if (direct) {
      output.push(...direct);
      cursor += 1;
      continue;
    }
    output.push(first);
    cursor += 1;
  }

  return output.join(' ');
}

/**
 * Replaces known alternative names with their canonical catalogue spelling.
 * Longer phrases are checked first so "خبز توست" becomes "توست" rather than
 * the generic "خبز" → "عيش" replacement.
 */
export function canonicalizeProductName(value: string): string {
  const normalized = normalizeProductText(value);
  if (!normalized) return '';
  const cached = canonicalCache.get(normalized);
  if (cached !== undefined) return cached;
  const result = computeCanonicalName(normalized);
  if (canonicalCache.size >= CANONICAL_CACHE_LIMIT) canonicalCache.clear();
  canonicalCache.set(normalized, result);
  return result;
}

const EMPTY_FORMS: readonly string[] = [];
const FORMS_CACHE_LIMIT = 8000;
const formsCache = new Map<string, readonly string[]>();

/**
 * Every normalized form a product name should match by: the text as written,
 * its synonym-corrected spelling, and the same forms without Arabic "ال".
 * Order matters: the raw text comes first so an exact user-created product wins
 * over a synonym match against a seeded one.
 */
export function productNameForms(value: string): readonly string[] {
  const normalized = normalizeProductText(value);
  if (!normalized) return EMPTY_FORMS;
  const cached = formsCache.get(normalized);
  if (cached) return cached;
  const canonical = canonicalizeProductName(normalized);
  const forms: string[] = [];
  const seen = new Set<string>();
  for (const form of [
    normalized,
    canonical,
    stripArabicArticles(normalized),
    stripArabicArticles(canonical),
  ]) {
    if (!form || seen.has(form)) continue;
    seen.add(form);
    forms.push(form);
  }
  if (formsCache.size >= FORMS_CACHE_LIMIT) formsCache.clear();
  formsCache.set(normalized, forms);
  return forms;
}

/** The raw/spelling-fold variants only, without synonym correction. */
export function rawProductNameVariants(value: string): string[] {
  const normalized = normalizeProductText(value);
  if (!normalized) return [];
  const stripped = stripArabicArticles(normalized);
  return stripped && stripped !== normalized && stripped.length >= 2
    ? [normalized, stripped]
    : [normalized];
}

export interface ProductNameVariant {
  value: string;
  /** True when this variant comes from synonym correction, not the typed spelling. */
  canonicallyCorrected: boolean;
}

/**
 * Query variants for suggestions: raw spellings first (never marked as a
 * correction), then their synonym-corrected forms.
 */
export function productNameQueryVariants(value: string): ProductNameVariant[] {
  const normalized = normalizeProductText(value);
  if (!normalized) return [];
  const canonical = canonicalizeProductName(normalized);
  const variants: ProductNameVariant[] = [];
  const seen = new Set<string>();
  const add = (form: string, canonicallyCorrected: boolean) => {
    if (form.length < 2 || seen.has(form)) return;
    seen.add(form);
    variants.push({ value: form, canonicallyCorrected });
  };
  add(normalized, false);
  add(stripArabicArticles(normalized), false);
  add(canonical, true);
  add(stripArabicArticles(canonical), true);
  return variants;
}

/** Splits the free-text "Other names" field into unique product aliases. */
export function parseProductSynonyms(value: string | undefined | null): string[] {
  if (!value) return [];
  const seen = new Set<string>();
  const names: string[] = [];
  for (const raw of value.split(/[,،;؛\n\r]+/)) {
    const name = raw.replace(/\s+/g, ' ').trim();
    if (!name) continue;
    const key = normalizeProductText(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    names.push(name);
  }
  return names;
}
