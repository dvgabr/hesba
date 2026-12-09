import {
  ISAGHA_CACHE_KEY,
  ensureIsagha,
  getIsaghaState,
  resetIsaghaForTests,
} from '@/services/remote/isagha';
import { ISAGHA_TTL_MS } from '@/utils/isagha';

const mockStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStore.set(key, value);
    }),
  },
}));

const HTML = `
<table data-testid="prices-table">
  <tbody>
    <tr data-testid="prices-row" data-unit="21" x-bind:hidden="unit !== '21'">
      <td>عيار 21</td>
      <td><span data-testid="price-figure">5940</span>ج.م</td>
      <td data-gap="positive"><span data-testid="price-figure">233</span>ج.م</td>
      <td><span data-testid="price-figure">5885</span>ج.م</td>
      <td data-gap="positive"><span data-testid="price-figure">189</span>ج.م</td>
      <td>-5 ج.م</td>
      <td>-0.08%</td>
    </tr>
  </tbody>
</table>
`;

function htmlResponse(body: string) {
  return {
    ok: true,
    status: 200,
    text: async () => body,
  };
}

function cached(fetchedAt: number) {
  return JSON.stringify({
    source: 'iSagha',
    fetchedAt,
    rows: [
      {
        unit: '21',
        name: 'عيار 21',
        type: 'gram',
        karat: 21,
        currency: 'EGP',
        sell: 5200,
        sellGap: 100,
        sellGapDirection: 'positive',
        buy: 5100,
        buyGap: 80,
        buyGapDirection: 'positive',
        change: 0,
        changePercent: 0,
      },
    ],
  });
}

describe('iSagha service', () => {
  beforeEach(() => {
    mockStore.clear();
    resetIsaghaForTests();
  });

  it('fetches the page once and reuses the cache inside the window', async () => {
    const fetchSpy = jest.fn(async () => htmlResponse(HTML));
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const first = await ensureIsagha();
    expect(first?.rows[0]).toMatchObject({ karat: 21, sell: 5940, buy: 5885 });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(mockStore.get(ISAGHA_CACHE_KEY)).toContain('"karat":21');

    const second = await ensureIsagha();
    expect(second).toEqual(first);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('refreshes a snapshot older than the window', async () => {
    const fetchSpy = jest.fn(async () => htmlResponse(HTML));
    globalThis.fetch = fetchSpy as unknown as typeof fetch;
    mockStore.set(ISAGHA_CACHE_KEY, cached(Date.now() - ISAGHA_TTL_MS - 1_000));

    const prices = await ensureIsagha();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(prices?.rows[0]?.sell).toBe(5940);
    expect(getIsaghaState().status).toBe('ready');
  });

  it('keeps the last known prices when the request fails', async () => {
    globalThis.fetch = jest.fn(async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    mockStore.set(ISAGHA_CACHE_KEY, cached(Date.now() - ISAGHA_TTL_MS - 1_000));

    const prices = await ensureIsagha();
    expect(prices?.rows[0]?.sell).toBe(5200);
    expect(getIsaghaState().error).toBe('offline');
    expect(getIsaghaState().prices?.rows[0]?.buy).toBe(5100);
  });

  it('reports an error when the page no longer has a price table', async () => {
    globalThis.fetch = jest.fn(async () => htmlResponse('<html>maintenance</html>')) as unknown as
      typeof fetch;

    const prices = await ensureIsagha();
    expect(prices).toBeNull();
    expect(getIsaghaState().status).toBe('error');
    expect(getIsaghaState().error).toContain('not found');
  });
});
