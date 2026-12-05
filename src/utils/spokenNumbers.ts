/**
 * Turns spoken number words into digits for voice quick add.
 *
 * Speech engines return "طماطم كيلوين بخمسين جنيه" or "two kilos of tomatoes
 * for fifty", not the digits the text parser expects. This converts the number
 * words while leaving every other token untouched, so the same quick-add
 * parser can handle typed and dictated input:
 *
 *   "two kilos of tomatoes for fifty"      -> "2 kilos of tomatoes for 50"
 *   "خمسة وعشرين جنيه"                      -> "25 جنيه"
 *   "مية وخمسين"                            -> "150"
 *
 * It understands English numbers up to millions and Arabic numbers as they are
 * usually spoken in Egypt and the Gulf, including the dual forms that already
 * imply a quantity ("كيلوين" -> "2 كيلو").
 */

const ENGLISH_WORDS: Record<string, number> = {
  zero: 0,
  oh: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

/**
 * Arabic words after `normalizeWord`: diacritics removed, alef/ya/ta-marbuta
 * folded, so only one spelling per word is needed here.
 */
const ARABIC_WORDS: Record<string, number> = {
  صفر: 0,
  واحد: 1,
  واحده: 1,
  احد: 1,
  اثنان: 2,
  اثنين: 2,
  اثنا: 2,
  اثني: 2,
  اثنتين: 2,
  اتنين: 2,
  تنين: 2,
  ثلاثه: 3,
  ثلاث: 3,
  تلاته: 3,
  تلات: 3,
  اربعه: 4,
  اربع: 4,
  خمسه: 5,
  خمس: 5,
  سته: 6,
  ست: 6,
  سبعه: 7,
  سبع: 7,
  ثمانيه: 8,
  ثمان: 8,
  تمانيه: 8,
  تمان: 8,
  تسعه: 9,
  تسع: 9,
  عشره: 10,
  عشر: 10,
  عشرين: 20,
  عشرون: 20,
  ثلاثين: 30,
  ثلاثون: 30,
  تلاتين: 30,
  تلاتون: 30,
  اربعين: 40,
  اربعون: 40,
  خمسين: 50,
  خمسون: 50,
  ستين: 60,
  ستون: 60,
  سبعين: 70,
  سبعون: 70,
  ثمانين: 80,
  ثمانون: 80,
  تمانين: 80,
  تمانون: 80,
  تسعين: 90,
  تسعون: 90,
  مئه: 100,
  مائه: 100,
  مايه: 100,
  ميه: 100,
  ميتين: 200,
  مئتين: 200,
  مايتين: 200,
  الف: 1000,
  الاف: 1000,
  الفان: 2000,
  الفين: 2000,
  مليون: 1000000,
  مليونين: 2000000,
};

const MULTIPLIERS: Record<string, number> = {
  hundred: 100,
  thousand: 1000,
  million: 1000000,
};

/** Words that already carry a quantity, e.g. "كيلوين" (two kilos). */
const ARABIC_DUALS: Record<string, string> = {
  كيلوين: '2 كيلو',
  كيلوجرامين: '2 كيلو',
  لترين: '2 لتر',
  علبتين: '2 علبه',
  كيسين: '2 كيس',
  كرتونتين: '2 كرتون',
  زجاجتين: '2 زجاجه',
  حبتين: '2 حبه',
  قطعتين: '2 قطعه',
  دستتين: '2 دسته',
  باكيتين: '2 باكيت',
};

const CONNECTORS = new Set(['and', 'و']);

function normalizeWord(value: string): string {
  return value
    .toLocaleLowerCase('en')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/\u0640/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]/gu, '');
}

const COMPOSED_HUNDREDS: Record<string, number> = {
  ثلاث: 3,
  تلات: 3,
  اربع: 4,
  خمس: 5,
  ست: 6,
  سبع: 7,
  ثمان: 8,
  تمان: 8,
  تسع: 9,
};

function wordValue(word: string): number | null {
  if (word in ENGLISH_WORDS) return ENGLISH_WORDS[word]!;
  if (word in MULTIPLIERS) return MULTIPLIERS[word]!;
  if (word in ARABIC_WORDS) return ARABIC_WORDS[word]!;

  // "ثلاثمائة" is written as one word. After folding it becomes
  // "ثلاثمائه", which the word map cannot list exhaustively.
  const composed = /^(ثلاث|تلات|اربع|خمس|ست|سبع|ثمان|تمان|تسع)(مئه|مائه|مايه|ميه)$/.exec(
    word,
  );
  if (composed) return (COMPOSED_HUNDREDS[composed[1]!] ?? 0) * 100;
  return null;
}

/** Strips a leading conjunction/preposition ("و", "ب", "ل") from a number word. */
function stripArabicPrefix(word: string): string {
  if (word.length <= 2) return word;
  const first = word.charAt(0);
  if (first !== 'و' && first !== 'ب' && first !== 'ل') return word;
  const rest = word.slice(1);
  return wordValue(rest) === null ? word : rest;
}

interface NumberMatch {
  value: number;
  length: number;
}

/**
 * Greedily reads one number phrase starting at `start`.
 *
 * Values below 100 add up ("twenty five" -> 25, "خمسة وعشرين" -> 25), values
 * between 100 and 999 act as a multiplier for the current group ("three
 * hundred" -> 300) and thousands/millions roll the group into the total.
 */
function readNumber(tokens: readonly string[], start: number): NumberMatch | null {
  let total = 0;
  let current = 0;
  let matched = 0;
  let index = start;

  while (index < tokens.length) {
    const normalized = normalizeWord(tokens[index]!);
    const word = stripArabicPrefix(normalized);

    if (CONNECTORS.has(word)) {
      if (matched === 0) return null;
      index += 1;
      continue;
    }

    const value = wordValue(word);
    if (value === null) break;

    matched += 1;
    index += 1;

    if (value < 100) {
      current += value;
    } else if (value < 1000) {
      current = (current === 0 ? 1 : current) * value;
    } else {
      total += (current === 0 ? 1 : current) * value;
      current = 0;
    }
  }

  return matched > 0 ? { value: total + current, length: index - start } : null;
}

/**
 * Replaces spoken numbers with digits. A transcript with no number words is
 * returned unchanged, so it is safe to run over every recognition result.
 */
export function spokenNumbersToDigits(input: string): string {
  const prepared = input
    .replace(/[-–—]/g, ' ')
    // Keep `.` and `,` so decimals such as "2.5" survive; the quick-add parser
    // already treats commas as separators only when they are not digits.
    .replace(/[;:!?،؛]/g, ' ');
  const tokens = prepared.split(/\s+/).filter(Boolean);
  const output: string[] = [];

  let index = 0;
  while (index < tokens.length) {
    const normalized = normalizeWord(tokens[index]!);
    const dualKey = stripArabicPrefix(normalized);
    const dual = ARABIC_DUALS[dualKey];
    if (dual) {
      output.push(dual);
      index += 1;
      continue;
    }

    const match = readNumber(tokens, index);
    if (match && match.length > 0) {
      output.push(String(match.value));
      index += match.length;
      continue;
    }

    output.push(tokens[index]!);
    index += 1;
  }

  return output.join(' ');
}
