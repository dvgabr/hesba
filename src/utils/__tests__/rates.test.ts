import {
  RATES_TTL_MS,
  convertMinor,
  goldGramPriceMinor,
  goldRatesFromApi,
  isRatesStale,
  parseRatesCache,
  type GoldRates,
} from '../rates';

const fx = { USD: 1, EGP: 50, SAR: 3.75 };

function rates(overrides: Partial<GoldRates> = {}): GoldRates {
  return {
    // 3,103.34768 USD per troy ounce ≈ 99.77 USD per gram.
    gram24kUsdMinor: 9_977,
    usdRates: { USD: 1, EGP: 50, SAR: 3.75 },
    fetchedAt: 1_000,
    ...overrides,
  };
}

describe('rates helpers', () => {
  it('turns the per-ounce quote into a per-gram price', () => {
    expect(goldRatesFromApi(3_103.34768, fx, 1_700_000)?.gram24kUsdMinor).toBe(9_977);
    expect(goldRatesFromApi(3_103.34768, fx, 1_700_000)?.fetchedAt).toBe(1_700_000);
  });

  it('rejects missing or invalid API values instead of showing zero prices', () => {
    expect(goldRatesFromApi(undefined, fx)).toBeNull();
    expect(goldRatesFromApi(0, fx)).toBeNull();
    expect(goldRatesFromApi(3_100, { USD: 1, EGP: 0, SAR: 3.75 })).toBeNull();
    expect(goldRatesFromApi(3_100, { USD: 1, EGP: 50 })).toBeNull();
  });

  it('scales the 24k price by karat and converts the currency', () => {
    const snapshot = rates();
    // 99.77 × 50 × (21 / 24) = 4,364.94 EGP per gram.
    expect(goldGramPriceMinor(snapshot, 'EGP', 21)).toBe(436_494);
    expect(goldGramPriceMinor(snapshot, 'SAR', 24)).toBe(37_414);
    expect(goldGramPriceMinor(snapshot, 'USD', 24)).toBe(9_977);
    // Out-of-range karats are clamped rather than producing nonsense.
    expect(goldGramPriceMinor(snapshot, 'USD', 0)).toBe(Math.round(9_977 / 24));
    expect(goldGramPriceMinor(snapshot, 'USD', 30)).toBe(9_977);
  });

  it('converts amounts between supported currencies', () => {
    const snapshot = rates();
    expect(convertMinor(100, 'USD', 'USD', snapshot)).toBe(100);
    expect(convertMinor(100, 'USD', 'EGP', snapshot)).toBe(5_000);
    expect(convertMinor(5_000, 'EGP', 'USD', snapshot)).toBe(100);
    expect(convertMinor(3_750, 'SAR', 'EGP', snapshot)).toBe(50_000);
  });

  it('only treats a snapshot as stale after the 30-minute window', () => {
    const now = 10_000_000;
    const snapshot = rates({ fetchedAt: now });
    expect(isRatesStale(snapshot, now + RATES_TTL_MS - 1)).toBe(false);
    expect(isRatesStale(snapshot, now + RATES_TTL_MS)).toBe(true);
  });

  it('round-trips a cache entry and rejects corrupted ones', () => {
    const snapshot = rates();
    expect(parseRatesCache(JSON.stringify(snapshot))).toEqual(snapshot);
    expect(parseRatesCache(null)).toBeNull();
    expect(parseRatesCache('not json')).toBeNull();
    expect(parseRatesCache(JSON.stringify({ ...snapshot, gram24kUsdMinor: 0 }))).toBeNull();
    expect(parseRatesCache(JSON.stringify({ ...snapshot, usdRates: { USD: 1 } }))).toBeNull();
  });
});
