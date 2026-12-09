import { View } from 'react-native';

import { act, render, renderHook, waitFor } from '@testing-library/react-native';

import { useLocalQuery } from '@/hooks/useLocalQuery';
import { mutateLocalData, readLocalData } from '@/services/local/db';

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

describe('useLocalQuery', () => {
  it('reports loading until the store is read, then returns the projection', async () => {
    const loadingStates: boolean[] = [];

    function Probe() {
      const { loading, data } = useLocalQuery('test:loading', (store) => store.shoppingLists.length);
      loadingStates.push(loading);
      return <View testID={loading ? 'loading' : `data-${data}`} />;
    }

    const screen = await render(<Probe />);

    expect(loadingStates[0]).toBe(true);
    await screen.findByTestId('data-0');
    expect(loadingStates.at(-1)).toBe(false);
  });

  it('shares one derived value between hooks that use the same key', async () => {
    await readLocalData();
    let selectorRuns = 0;
    const compute = (store: Awaited<ReturnType<typeof readLocalData>>) => {
      selectorRuns += 1;
      return store.categories.length;
    };

    const first = await renderHook(() => useLocalQuery('test:shared', compute));
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    const runsAfterFirst = selectorRuns;

    const second = await renderHook(() => useLocalQuery('test:shared', compute));
    expect(second.result.current.loading).toBe(false);
    expect(second.result.current.data).toBe(first.result.current.data);

    // The cached snapshot means the second screen does not re-run the selector.
    expect(selectorRuns).toBe(runsAfterFirst);
  });

  it('only invalidates queries whose collections changed', async () => {
    await readLocalData();
    let purchaseRuns = 0;
    const { result } = await renderHook(() =>
      useLocalQuery(
        'test:scoped-purchases',
        (store) => {
          purchaseRuns += 1;
          return store.purchases.length;
        },
        ['purchases'],
      ),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    const runsBefore = purchaseRuns;

    await act(async () => {
      await mutateLocalData((data) => {
        data.items.push({
          id: 'scoped-item',
          householdId: 'local-household',
          listId: 'scoped-list',
          productNameSnapshot: 'Scoped product',
          quantity: 1,
          unit: 'piece',
          categoryId: 'other',
          status: 'pending',
          addedBy: 'local-user',
          addedAt: Date.now(),
          updatedAt: Date.now(),
          updatedBy: 'local-user',
        });
      }, ['items']);
    });

    // Editing a shopping list item must not re-run purchase selectors, which is
    // what kept the expense charts and product catalog re-rendering.
    expect(purchaseRuns).toBe(runsBefore);

    await act(async () => {
      await mutateLocalData((data) => {
        data.purchases.splice(0, data.purchases.length);
      }, ['purchases']);
    });
    await waitFor(() => expect(purchaseRuns).toBeGreaterThan(runsBefore));
  });

  it('recomputes when the store changes', async () => {
    await readLocalData();
    const { result } = await renderHook(() =>
      useLocalQuery('test:revision', (store) => store.categories.length),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    const before = result.current.data ?? 0;

    await act(async () => {
      await mutateLocalData((data) => {
        data.categories.push({ ...data.categories[0]!, id: 'test-category' });
      });
    });

    await waitFor(() => expect(result.current.data).toBe(before + 1));
  });
});
