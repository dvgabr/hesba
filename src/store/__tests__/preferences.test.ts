import { usePreferencesStore } from '../preferences';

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
    removeItem: jest.fn(async (key: string) => {
      mockStore.delete(key);
    }),
  },
}));

describe('preferences store', () => {
  beforeEach(() => {
    usePreferencesStore.getState().setHideAmounts(true);
  });

  it('defaults to hiding amounts and toggles the privacy flag', () => {
    expect(usePreferencesStore.getState().hideAmounts).toBe(true);

    usePreferencesStore.getState().toggleHideAmounts();
    expect(usePreferencesStore.getState().hideAmounts).toBe(false);

    usePreferencesStore.getState().toggleHideAmounts();
    expect(usePreferencesStore.getState().hideAmounts).toBe(true);

    usePreferencesStore.getState().setHideAmounts(false);
    expect(usePreferencesStore.getState().hideAmounts).toBe(false);
  });

  it('restores a saved hide-amounts preference during hydration', async () => {
    usePreferencesStore.getState().setHideAmounts(false);
    mockStore.set(
      'family-expenses-preferences',
      JSON.stringify({ state: { hideAmounts: true, liveRates: true }, version: 0 }),
    );

    await usePreferencesStore.persist.rehydrate();

    expect(usePreferencesStore.getState().hideAmounts).toBe(true);
  });
});
