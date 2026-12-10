import type { Language } from '@/types';

export interface MonthRange {
  start: number;
  end: number;
  key: string;
}

export function monthKey(date: Date | number): string {
  const value = typeof date === 'number' ? new Date(date) : date;
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}`;
}

/** Half-open local-calendar range [start, end) for a month, matching `monthKey`. */
export function monthRange(year: number, month: number): MonthRange {
  if (month < 1 || month > 12) throw new Error(`Invalid month: ${month}`);
  const start = new Date(year, month - 1, 1).getTime();
  const end = new Date(year, month, 1).getTime();
  return { start, end, key: `${year}-${String(month).padStart(2, '0')}` };
}

export function previousMonth(year: number, month: number): { year: number; month: number } {
  if (month === 1) return { year: year - 1, month: 12 };
  return { year, month: month - 1 };
}

export function monthKeysBack(count: number, from = new Date()): string[] {
  const keys: string[] = [];
  let year = from.getFullYear();
  let month = from.getMonth() + 1;
  for (let index = 0; index < count; index += 1) {
    keys.unshift(monthKey(new Date(year, month - 1, 1)));
    const previous = previousMonth(year, month);
    year = previous.year;
    month = previous.month;
  }
  return keys;
}

const MS_PER_DAY = 86_400_000;

/** Local calendar day for a moment in time, formatted as `YYYY-MM-DD`. */
export function localIsoDate(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`;
}

export interface MonthCell {
  /** Calendar day as `YYYY-MM-DD`. */
  iso: string;
  /** Day number inside its own month. */
  day: number;
  /** True for the leading/trailing days borrowed from the neighbouring month. */
  outside: boolean;
}

/** 0 = Sunday, matching the grid header used by the date picker. */
export function weekdayIndex(iso: string): number {
  if (!isValidIsoDate(iso)) throw new Error(`Invalid date: ${iso}`);
  const [year, month, day] = iso.split('-');
  return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))).getUTCDay();
}

/**
 * Six weeks of Gregorian days for a month grid, starting on Sunday. Adjacent
 * days are included so every row is full and the month never jumps height.
 */
export function gregorianMonthGrid(year: number, month: number): MonthCell[] {
  if (month < 1 || month > 12) throw new Error(`Invalid month: ${month}`);
  const first = new Date(Date.UTC(year, month - 1, 1));
  const start = first.getTime() - first.getUTCDay() * MS_PER_DAY;
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start + index * MS_PER_DAY);
    return {
      iso: `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(
        date.getUTCDate(),
      ).padStart(2, '0')}`,
      day: date.getUTCDate(),
      outside: date.getUTCMonth() !== month - 1 || date.getUTCFullYear() !== year,
    };
  });
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Strict YYYY-MM-DD check. `new Date('2026-02-31')` does not fail, it rolls
 * over to 3 March, so the parts are rebuilt and compared with the input.
 */
export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const rebuilt = new Date(year, month - 1, day, 12);
  return (
    rebuilt.getFullYear() === year && rebuilt.getMonth() === month - 1 && rebuilt.getDate() === day
  );
}

/** Local-noon timestamp for a stored YYYY-MM-DD, or undefined for an unreal day. */
export function isoDateToTimestamp(value: string | undefined | null): number | undefined {
  if (!isValidIsoDate(value)) return undefined;
  const timestamp = new Date(`${value}T12:00:00`).getTime();
  return Number.isFinite(timestamp) ? timestamp : undefined;
}

let activeLanguage: Language = 'en';

/**
 * Dates follow the UI language. The root config provider calls this when the
 * language changes, so every screen formats without threading a language
 * argument through a dozen components.
 */
export function setDateFormatLanguage(language: Language): void {
  activeLanguage = language;
}

const DATE_LOCALE: Record<Language, string> = { en: 'en-US', ar: 'ar-EG' };

const dateFormatters = new Map<Language, Intl.DateTimeFormat>();
const timeFormatters = new Map<Language, Intl.DateTimeFormat>();

function dateFormatter(language: Language): Intl.DateTimeFormat {
  const cached = dateFormatters.get(language);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat(DATE_LOCALE[language], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  dateFormatters.set(language, formatter);
  return formatter;
}

function timeFormatter(language: Language): Intl.DateTimeFormat {
  const cached = timeFormatters.get(language);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat(DATE_LOCALE[language], {
    hour: '2-digit',
    minute: '2-digit',
  });
  timeFormatters.set(language, formatter);
  return formatter;
}

/**
 * A missing or unusable timestamp renders as a placeholder. `Intl.format` on an
 * invalid Date throws a RangeError, which used to take the whole dues screen
 * down when one restored record held a bad date.
 */
export function formatDate(timestamp: number | undefined, language: Language = activeLanguage): string {
  if (timestamp === undefined || !Number.isFinite(timestamp)) return '—';
  return dateFormatter(language).format(new Date(timestamp));
}

export function formatTime(timestamp: number | undefined, language: Language = activeLanguage): string {
  if (timestamp === undefined || !Number.isFinite(timestamp)) return '—';
  return timeFormatter(language).format(new Date(timestamp));
}

const monthFormatters = new Map<Language, Intl.DateTimeFormat>();

function monthFormatter(language: Language): Intl.DateTimeFormat {
  const cached = monthFormatters.get(language);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat(DATE_LOCALE[language], {
    month: 'long',
    year: 'numeric',
    // The caller passes a calendar month, not a moment, so formatting must not
    // shift into the previous month for locales behind UTC.
    timeZone: 'UTC',
  });
  monthFormatters.set(language, formatter);
  return formatter;
}

/** Localized "December 2026" / "ديسمبر ٢٠٢٦" heading for a calendar month. */
export function formatMonthYear(
  year: number,
  month: number,
  language: Language = activeLanguage,
): string {
  return monthFormatter(language).format(new Date(Date.UTC(year, month - 1, 1)));
}

const monthShortFormatters = new Map<Language, Intl.DateTimeFormat>();

function monthShortFormatter(language: Language): Intl.DateTimeFormat {
  const cached = monthShortFormatters.get(language);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat(DATE_LOCALE[language], {
    month: 'short',
    // Same reason as the long heading: the input is a calendar month, not a
    // moment, so a UTC date must not shift a month back locally.
    timeZone: 'UTC',
  });
  monthShortFormatters.set(language, formatter);
  return formatter;
}

/** Short localized month label for compact charts ("Dec" / "ديسمبر"). */
export function formatMonthShort(
  year: number,
  month: number,
  language: Language = activeLanguage,
): string {
  return monthShortFormatter(language).format(new Date(Date.UTC(year, month - 1, 1)));
}
