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

  it('shows both home cards by default and toggles them independently', () => {
    expect(usePreferencesStore.getState().showSavingsOnHome).toBe(true);
    expect(usePreferencesStore.getState().showZakatOnHome).toBe(true);

    usePreferencesStore.getState().setShowSavingsOnHome(false);
    expect(usePreferencesStore.getState().showSavingsOnHome).toBe(false);
    expect(usePreferencesStore.getState().showZakatOnHome).toBe(true);

    usePreferencesStore.getState().setShowZakatOnHome(false);
    expect(usePreferencesStore.getState().showZakatOnHome).toBe(false);

    usePreferencesStore.getState().setShowSavingsOnHome(true);
    usePreferencesStore.getState().setShowZakatOnHome(true);
  });

  it('keeps the home cards visible when a saved preference predates them', async () => {
    usePreferencesStore.setState({ showSavingsOnHome: true, showZakatOnHome: true });
    mockStore.set(
      'family-expenses-preferences',
      JSON.stringify({
        state: { hideAmounts: false, liveRates: true, showSavingsOnHome: false },
        version: 0,
      }),
    );

    await usePreferencesStore.persist.rehydrate();

    expect(usePreferencesStore.getState().showSavingsOnHome).toBe(false);
    expect(usePreferencesStore.getState().showZakatOnHome).toBe(true);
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
