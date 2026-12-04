import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  goldRatesFromApi,
  isRatesStale,
  parseRatesCache,
  type GoldRates,
} from '@/utils/rates';

/**
 * Live gold and currency rates for the savings screen.
 *
 * Two keyless public APIs are used:
 * - gold-api.com quotes the spot price of one troy ounce of 24k gold in USD.
 * - open.er-api.com returns USD-based exchange rates.
 *
 * The combined snapshot is cached in AsyncStorage for 30 minutes. Opening the
 * savings screen repeatedly reuses the cache; only a stale or forced refresh
 * reaches the network. A failed refresh keeps the last known values so the app
 * still works offline.
 */
export const RATES_CACHE_KEY = 'family-expenses-rates-v1';
const GOLD_URL = 'https://api.gold-api.com/price/XAU';
const FX_URL = 'https://open.er-api.com/v6/latest/USD';
const REQUEST_TIMEOUT_MS = 15_000;

export type RatesStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface RatesSnapshot {
  rates: GoldRates | null;
  status: RatesStatus;
  error: string | null;
  /** The cache has been read once, so `rates` is authoritative. */
  hydrated: boolean;
}

let snapshot: RatesSnapshot = {
  rates: null,
  status: 'idle',
  error: null,
  hydrated: false,
};

const listeners = new Set<() => void>();
let inFlight: Promise<GoldRates | null> | null = null;
let hydration: Promise<void> | null = null;

function publish(patch: Partial<RatesSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  for (const listener of listeners) listener();
}

export function subscribeRates(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * A stable object is required by `useSyncExternalStore`; a new object is only
 * created when `publish` runs.
 */
export function getRatesSnapshot(): RatesSnapshot {
  return snapshot;
}

async function fetchJson(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new Error(`Rates request failed (${response.status})`);
    }
    return (await response.json()) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

/** Reads the stored snapshot exactly once per app run. */
export function hydrateRates(): Promise<void> {
  if (snapshot.hydrated) return Promise.resolve();
  if (hydration) return hydration;

  hydration = (async () => {
    let cached: GoldRates | null = null;
    try {
      cached = parseRatesCache(await AsyncStorage.getItem(RATES_CACHE_KEY));
    } catch {
      // A broken cache must not stop the app from trying the network.
      cached = null;
    }
    publish({
      rates: snapshot.rates ?? cached,
      status: snapshot.rates || cached ? 'ready' : snapshot.status,
      hydrated: true,
    });
    hydration = null;
  })();

  return hydration;
}

async function fetchRates(): Promise<GoldRates> {
  const [gold, fx] = await Promise.all([fetchJson(GOLD_URL), fetchJson(FX_URL)]);

  const goldPrice = (gold as { price?: unknown } | null)?.price;
  const fxRates = (fx as { rates?: Record<string, unknown> } | null)?.rates;
  const rates = goldRatesFromApi(goldPrice, fxRates);
  if (!rates) throw new Error('Unexpected rates response');

  // Persisting is best-effort: the fresh values are still used this session.
  try {
    await AsyncStorage.setItem(RATES_CACHE_KEY, JSON.stringify(rates));
  } catch {
    // Ignore cache write failures; they only affect the next cold start.
  }
  return rates;
}

/**
 * Returns cached rates when they are younger than 30 minutes, otherwise
 * fetches a fresh snapshot. Concurrent callers share one request.
 */
export function ensureRates(): Promise<GoldRates | null> {
  return refreshRates(false);
}

/** Fetches regardless of age; used by the screen's retry / refresh action. */
export function refreshRates(force = true): Promise<GoldRates | null> {
  const request = (async () => {
    await hydrateRates();
    if (!force && snapshot.rates && !isRatesStale(snapshot.rates)) {
      return snapshot.rates;
    }
    if (inFlight) return inFlight;

    publish({ status: 'loading', error: null });
    inFlight = (async () => {
      try {
        const rates = await fetchRates();
        publish({ rates, status: 'ready', error: null });
        return rates;
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : 'Could not load rates';
        // Stale values are better than an empty screen; the error stays visible.
        publish({
          status: snapshot.rates ? 'ready' : 'error',
          error: message,
        });
        return snapshot.rates;
      } finally {
        inFlight = null;
      }
    })();

    return inFlight;
  })();

  return request;
}

/** Test-only helper: clears the in-memory snapshot, hydration and in-flight state. */
export function resetRatesForTests() {
  snapshot = { rates: null, status: 'idle', error: null, hydrated: false };
  inFlight = null;
  hydration = null;
}
