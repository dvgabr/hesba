/**
 * Direction helpers for mixed Arabic and number text.
 *
 * A number pair written as one string ("3 / 14") is a run of left-to-right
 * numbers with neutral punctuation between them. Inside an Arabic paragraph the
 * bidi algorithm is free to lay those runs out in either order, and it does:
 * the same string renders as "14 / 3", which is a different number. Wrapping
 * the pair in an isolate pins the order without changing the text.
 */
const LRI = '\u2066';
const PDI = '\u2069';

/** Wraps a left-to-right run so a right-to-left sentence cannot reorder it. */
export function isolateLtr(value: string): string {
  return `${LRI}${value}${PDI}`;
}

/** "3 / 14" that keeps its order in Arabic. */
export function ratioLabel(done: number, total: number): string {
  return isolateLtr(`${done} / ${total}`);
}
