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

const DATE_FORMAT = new Intl.DateTimeFormat('en-US', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const TIME_FORMAT = new Intl.DateTimeFormat('en-US', {
  hour: '2-digit',
  minute: '2-digit',
});

export function formatDate(timestamp: number | undefined): string {
  return timestamp === undefined ? '—' : DATE_FORMAT.format(new Date(timestamp));
}

export function formatTime(timestamp: number | undefined): string {
  return timestamp === undefined ? '—' : TIME_FORMAT.format(new Date(timestamp));
}
