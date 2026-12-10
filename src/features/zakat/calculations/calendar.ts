/**
 * Hijri calendar helpers for Zakat scheduling and the Hawl.
 *
 * The app has no Hijri calendar library and React Native's Intl calendar data
 * is platform-dependent. This module implements the tabular (arithmetic)
 * Islamic calendar, which is deterministic on every device and therefore
 * testable. It is not the observed Umm al-Qura calendar: an observed month can
 * begin a day before or after the arithmetic date. Fixed schedules and Hawl
 * dates derived here are therefore tracking aids; the manual mode lets a user
 * enter the exact date their local calendar follows.
 *
 * Day strings are `YYYY-MM-DD` and are interpreted as calendar days, never as
 * timestamps, so time zones and daylight-saving changes cannot shift them.
 */

export interface HijriDate {
  year: number;
  month: number;
  day: number;
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}

export function isValidDateString(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const rebuilt = new Date(Date.UTC(year, month - 1, day));
  return (
    rebuilt.getUTCFullYear() === year &&
    rebuilt.getUTCMonth() === month - 1 &&
    rebuilt.getUTCDate() === day
  );
}

function parseParts(iso: string): { year: number; month: number; day: number } {
  const match = DATE_PATTERN.exec(iso);
  if (!match) throw new Error(`Invalid date: ${iso}`);
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

function fromParts(year: number, month: number, day: number): string {
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

/** Local calendar day for a moment in time, not the UTC day. */
export function todayIso(now: Date = new Date()): string {
  return fromParts(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** Local calendar day for an epoch-millisecond timestamp. */
export function isoFromTimestamp(timestamp: number): string {
  return todayIso(new Date(timestamp));
}

export function addDays(iso: string, days: number): string {
  const { year, month, day } = parseParts(iso);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return fromParts(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

/** Whole days from `from` to `to`; negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  const a = parseParts(from);
  const b = parseParts(to);
  const start = Date.UTC(a.year, a.month - 1, a.day);
  const end = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((end - start) / MS_PER_DAY);
}

/** Julian Day Number for a Gregorian calendar date (integer, noon-based). */
export function gregorianToJdn(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

export function jdnToGregorian(jdn: number): { year: number; month: number; day: number } {
  const a = jdn + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  return {
    year: 100 * b + d - 4800 + Math.floor(m / 10),
    month: m + 3 - 12 * Math.floor(m / 10),
    day: e - Math.floor((153 * m + 2) / 5) + 1,
  };
}

/** Tabular Islamic calendar, civil epoch (1 Muharram 1 AH = JDN 1948440). */
export function hijriToJdn(year: number, month: number, day: number): number {
  return (
    day +
    Math.ceil(29.5 * (month - 1)) +
    (year - 1) * 354 +
    Math.floor((3 + 11 * year) / 30) +
    1_948_439
  );
}

export function jdnToHijri(jdn: number): HijriDate {
  let l = jdn - 1_948_440 + 10_632;
  const n = Math.floor((l - 1) / 10_631);
  l = l - 10_631 * n + 354;
  const j =
    Math.floor((10_985 - l) / 5_316) * Math.floor((50 * l) / 17_719) +
    Math.floor(l / 5_670) * Math.floor((43 * l) / 15_238);
  l =
    l -
    Math.floor((30 - j) / 15) * Math.floor((17_719 * j) / 50) -
    Math.floor(j / 16) * Math.floor((15_238 * j) / 43) +
    29;
  const month = Math.floor((24 * l) / 709);
  const day = l - Math.floor((709 * month) / 24);
  return { year: 30 * n + j - 30, month, day };
}

export function isoToHijri(iso: string): HijriDate {
  const { year, month, day } = parseParts(iso);
  return jdnToHijri(gregorianToJdn(year, month, day));
}

export function hijriToIso(year: number, month: number, day: number): string {
  const { year: gy, month: gm, day: gd } = jdnToGregorian(hijriToJdn(year, month, day));
  return fromParts(gy, gm, gd);
}

/** 29 or 30 days, depending on the tabular leap-year cycle. */
export function hijriMonthLength(year: number, month: number): number {
  if (month < 1 || month > 12) throw new Error(`Invalid Hijri month: ${month}`);
  return hijriToJdn(year, month + 1, 1) - hijriToJdn(year, month, 1);
}

export function hijriYearLength(year: number): number {
  return hijriToJdn(year + 1, 1, 1) - hijriToJdn(year, 1, 1);
}

/**
 * Adds whole Hijri years while keeping the month and day. A day 30 that does
 * not exist in the target year is clamped to the 29th, so a schedule set at the
 * end of a month still resolves.
 */
export function addHijriYears(iso: string, years: number): string {
  const hijri = isoToHijri(iso);
  const year = hijri.year + years;
  const monthLength = hijriMonthLength(year, hijri.month);
  return hijriToIso(year, hijri.month, Math.min(hijri.day, monthLength));
}

/** One complete lunar year after the first day of the Hawl. */
export function hawlDueDate(startIso: string): string {
  return addHijriYears(startIso, 1);
}

/**
 * The next occurrence of a fixed Hijri month/day. When this year's date has
 * already passed, the following Hijri year is returned. The result is always
 * on or after `today`.
 */
export function nextFixedHijriDate(
  month: number,
  day: number,
  today: string,
): { iso: string; hijri: HijriDate } {
  if (month < 1 || month > 12 || day < 1 || day > 30) {
    throw new Error('Invalid fixed Hijri date');
  }
  const currentYear = isoToHijri(today).year;
  for (let year = currentYear - 1; year <= currentYear + 2; year += 1) {
    const clampedDay = Math.min(day, hijriMonthLength(year, month));
    const iso = hijriToIso(year, month, clampedDay);
    if (daysBetween(today, iso) >= 0) {
      return { iso, hijri: { year, month, day: clampedDay } };
    }
  }
  // The loop always returns for a sane input; this keeps the type total.
  const fallback = hijriToIso(currentYear + 1, month, Math.min(day, hijriMonthLength(currentYear + 1, month)));
  return { iso: fallback, hijri: isoToHijri(fallback) };
}

/** One fixed Hijri year earlier, used to label a fixed cycle's start. */
export function previousFixedHijriDate(month: number, day: number, dueIso: string): string {
  return addHijriYears(dueIso, -1);
}
