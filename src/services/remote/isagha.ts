import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  isIsaghaStale,
  parseIsaghaCache,
  parseIsaghaPrices,
  type IsaghaSnapshot,
} from '@/utils/isagha';

/**
 * iSagha gold market prices for the savings screen.
 *
 * The source is a public HTML page rather than an API. One cached snapshot is
 * shared by every screen, refreshed at most every 10 minutes, and kept when a
 * refresh fails so the screen still shows the last known market instead of an
 * empty panel. The request is only made when the user enabled live rates.
 */
export const ISAGHA_CACHE_KEY = 'family-expenses-isagha-v1';
export const ISAGHA_URL = 'https://market.isagha.com/prices';
const REQUEST_TIMEOUT_MS = 15_000;

export type IsaghaStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface IsaghaState {
  prices: IsaghaSnapshot | null;
  status: IsaghaStatus;
  error: string | null;
  /** The cache has been read once, so `prices` is authoritative. */
  hydrated: boolean;
}

let state: IsaghaState = {
  prices: null,
  status: 'idle',
  error: null,
  hydrated: false,
};

const listeners = new Set<() => void>();
let inFlight: Promise<IsaghaSnapshot | null> | null = null;
let hydration: Promise<void> | null = null;

function publish(patch: Partial<IsaghaState>) {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

export function subscribeIsagha(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Stable reference required by `useSyncExternalStore`. */
export function getIsaghaState(): IsaghaState {
  return state;
}

async function fetchPrices(): Promise<IsaghaSnapshot> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(ISAGHA_URL, {
      signal: controller.signal,
      headers: { Accept: 'text/html' },
    });
    if (!response.ok) {
      throw new Error(`iSagha request failed (${response.status})`);
    }
    const html = await response.text();
    const snapshot = parseIsaghaPrices(html);
    if (!snapshot) throw new Error('iSagha price table not found');
    return snapshot;
  } finally {
    clearTimeout(timer);
  }
}

/** Reads the stored snapshot exactly once per app run. */
export function hydrateIsagha(): Promise<void> {
  if (state.hydrated) return Promise.resolve();
  if (hydration) return hydration;

  hydration = (async () => {
    let cached: IsaghaSnapshot | null = null;
    try {
      cached = parseIsaghaCache(await AsyncStorage.getItem(ISAGHA_CACHE_KEY));
    } catch {
      cached = null;
    }
    publish({
      prices: state.prices ?? cached,
      status: state.prices || cached ? 'ready' : state.status,
      hydrated: true,
    });
    hydration = null;
  })();

  return hydration;
}

/**
 * Returns the cached snapshot while it is younger than the refresh window,
 * otherwise fetches a new one. Concurrent callers share one request.
 */
export function ensureIsagha(): Promise<IsaghaSnapshot | null> {
  return refreshIsagha(false);
}

/** Fetches regardless of age; used by the panel's refresh action. */
export function refreshIsagha(force = true): Promise<IsaghaSnapshot | null> {
  return (async () => {
    await hydrateIsagha();
    if (!force && state.prices && !isIsaghaStale(state.prices)) {
      return state.prices;
    }
    if (inFlight) return inFlight;

    publish({ status: 'loading', error: null });
    inFlight = (async () => {
      try {
        const prices = await fetchPrices();
        publish({ prices, status: 'ready', error: null });
        // Persisting is best-effort: the fresh values are still used this session.
        try {
          await AsyncStorage.setItem(ISAGHA_CACHE_KEY, JSON.stringify(prices));
        } catch {
          // Ignore cache write failures; they only affect the next cold start.
        }
        return prices;
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : 'Could not load gold prices';
        publish({
          status: state.prices ? 'ready' : 'error',
          error: message,
        });
        return state.prices;
      } finally {
        inFlight = null;
      }
    })();

    return inFlight;
  })();
}

/** Test-only helper: clears the in-memory snapshot, hydration and in-flight state. */
export function resetIsaghaForTests() {
  state = { prices: null, status: 'idle', error: null, hydrated: false };
  inFlight = null;
  hydration = null;
}
