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

  it('shows the dashboard sections by default and toggles them independently', () => {
    expect(usePreferencesStore.getState().homeShowSavings).toBe(true);
    expect(usePreferencesStore.getState().homeShowZakat).toBe(true);
    expect(usePreferencesStore.getState().homeShowTrend).toBe(true);
    expect(usePreferencesStore.getState().homeShowCategory).toBe(true);
    expect(usePreferencesStore.getState().homeShowDues).toBe(true);

    usePreferencesStore.getState().setHomeShowSavings(false);
    usePreferencesStore.getState().setHomeShowZakat(false);
    expect(usePreferencesStore.getState().homeShowSavings).toBe(false);
    expect(usePreferencesStore.getState().homeShowZakat).toBe(false);

    usePreferencesStore.getState().setHomeShowTrend(false);
    expect(usePreferencesStore.getState().homeShowTrend).toBe(false);
    expect(usePreferencesStore.getState().homeShowCategory).toBe(true);

    usePreferencesStore.getState().setHomeShowCategory(false);
    usePreferencesStore.getState().setHomeShowDues(false);
    expect(usePreferencesStore.getState().homeShowCategory).toBe(false);
    expect(usePreferencesStore.getState().homeShowDues).toBe(false);

    usePreferencesStore.getState().setHomeShowSavings(true);
    usePreferencesStore.getState().setHomeShowZakat(true);
    usePreferencesStore.getState().setHomeShowTrend(true);
    usePreferencesStore.getState().setHomeShowCategory(true);
    usePreferencesStore.getState().setHomeShowDues(true);
  });

  it('keeps dashboard sections visible when a saved preference predates them', async () => {
    usePreferencesStore.setState({
      homeShowSavings: true,
      homeShowZakat: true,
      homeShowTrend: true,
      homeShowCategory: true,
      homeShowDues: true,
    });
    mockStore.set(
      'family-expenses-preferences',
      JSON.stringify({
        state: { hideAmounts: false, liveRates: true, homeShowDues: false },
        version: 0,
      }),
    );

    await usePreferencesStore.persist.rehydrate();

    expect(usePreferencesStore.getState().homeShowDues).toBe(false);
    expect(usePreferencesStore.getState().homeShowSavings).toBe(true);
    expect(usePreferencesStore.getState().homeShowZakat).toBe(true);
    expect(usePreferencesStore.getState().homeShowTrend).toBe(true);
    expect(usePreferencesStore.getState().homeShowCategory).toBe(true);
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
