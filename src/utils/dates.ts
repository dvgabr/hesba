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
