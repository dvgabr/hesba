import {
  RATES_CACHE_KEY,
  ensureRates,
  getRatesSnapshot,
  resetRatesForTests,
} from '@/services/remote/rates';
import { RATES_TTL_MS } from '@/utils/rates';

const mockStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
    getAllKeys: jest.fn(async () => [...mockStore.keys()]),
    multiRemove: jest.fn(async (keys: string[]) => {
      keys.forEach((key) => mockStore.delete(key));
    }),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStore.set(key, value);
    }),
  },
}));

function jsonResponse(body: unknown) {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  };
}

function fetchMock() {
  return jest.fn(async (url: string | URL | Request) => {
    if (String(url).includes('gold-api')) {
      return jsonResponse({ price: 3_103.34768 });
    }
    return jsonResponse({ rates: { USD: 1, EGP: 50, SAR: 3.75 } });
  });
}

function cachedSnapshot(fetchedAt: number) {
  return JSON.stringify({
    gram24kUsdMinor: 9_977,
    usdRates: { USD: 1, EGP: 60, SAR: 3.75 },
    fetchedAt,
  });
}

describe('rates service', () => {
  beforeEach(() => {
    mockStore.clear();
    resetRatesForTests();
  });

  it('fetches both sources once and reuses the cache within 30 minutes', async () => {
    const fetchSpy = fetchMock();
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const first = await ensureRates();
    expect(first?.usdRates).toEqual({ USD: 1, EGP: 50, SAR: 3.75 });
    expect(first?.gram24kUsdMinor).toBe(9_977);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(mockStore.get(RATES_CACHE_KEY)).toContain('"EGP":50');

    // Opening the screen again inside the window must not hit the network.
    const second = await ensureRates();
    expect(second).toEqual(first);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('refreshes when the cached snapshot is older than the window', async () => {
    const fetchSpy = fetchMock();
    globalThis.fetch = fetchSpy as unknown as typeof fetch;
    mockStore.set(RATES_CACHE_KEY, cachedSnapshot(Date.now() - RATES_TTL_MS - 1_000));

    const rates = await ensureRates();
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(rates?.usdRates.EGP).toBe(50);
    expect(getRatesSnapshot().status).toBe('ready');
    expect(mockStore.get(RATES_CACHE_KEY)).toContain('"EGP":50');
  });

  it('keeps the last known rates when the refresh fails', async () => {
    globalThis.fetch = jest.fn(async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    mockStore.set(RATES_CACHE_KEY, cachedSnapshot(Date.now() - RATES_TTL_MS - 1_000));

    const rates = await ensureRates();
    expect(rates?.usdRates.EGP).toBe(60);
    expect(getRatesSnapshot().rates?.usdRates.EGP).toBe(60);
    expect(getRatesSnapshot().error).toBe('offline');
  });
});
