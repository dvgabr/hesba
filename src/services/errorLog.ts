import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Local error log.
 *
 * The app has no backend and no crash reporter, so a failure on a real device
 * used to leave nothing behind. Every caught error is recorded here, capped, and
 * shown under Settings → Diagnostics, so the person using the app can read what
 * went wrong and share it. `recordError` is also the single place a remote
 * reporter would be attached to.
 */
export interface ErrorEntry {
  id: string;
  at: number;
  message: string;
  context?: string;
  stack?: string;
}

export const ERROR_LOG_KEY = 'family-expenses-error-log-v1';
const MAX_ENTRIES = 50;

function describe(error: unknown): { message: string; stack?: string } {
  if (error instanceof Error) {
    return { message: error.message, stack: error.stack };
  }
  if (typeof error === 'string') return { message: error };
  try {
    return { message: JSON.stringify(error) };
  } catch {
    return { message: 'Unknown error' };
  }
}

export async function readErrorLog(): Promise<ErrorEntry[]> {
  try {
    const raw = await AsyncStorage.getItem(ERROR_LOG_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is ErrorEntry =>
        typeof entry === 'object' && entry !== null && typeof (entry as ErrorEntry).message === 'string',
    );
  } catch {
    return [];
  }
}

async function write(entries: ErrorEntry[]): Promise<void> {
  try {
    await AsyncStorage.setItem(ERROR_LOG_KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)));
  } catch {
    // A log that cannot be written must never throw on top of the real error.
  }
}

/** Records one error. Never throws; the caller is already handling a failure. */
export async function recordError(error: unknown, context?: string): Promise<void> {
  const { message, stack } = describe(error);
  const entry: ErrorEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    at: Date.now(),
    message,
    context,
    stack,
  };
  const existing = await readErrorLog();
  await write([entry, ...existing]);
}

export async function clearErrorLog(): Promise<void> {
  await write([]);
}
