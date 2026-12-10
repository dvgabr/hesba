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

  it('shows both widget sections by default and toggles them independently', () => {
    expect(usePreferencesStore.getState().widgetShowSavings).toBe(true);
    expect(usePreferencesStore.getState().widgetShowZakat).toBe(true);

    usePreferencesStore.getState().setWidgetShowSavings(false);
    expect(usePreferencesStore.getState().widgetShowSavings).toBe(false);
    expect(usePreferencesStore.getState().widgetShowZakat).toBe(true);

    usePreferencesStore.getState().setWidgetShowZakat(false);
    expect(usePreferencesStore.getState().widgetShowZakat).toBe(false);

    usePreferencesStore.getState().setWidgetShowSavings(true);
    usePreferencesStore.getState().setWidgetShowZakat(true);
  });

  it('keeps widget sections visible when a saved preference predates them', async () => {
    usePreferencesStore.setState({ widgetShowSavings: true, widgetShowZakat: true });
    mockStore.set(
      'family-expenses-preferences',
      JSON.stringify({
        state: { hideAmounts: false, liveRates: true, widgetShowSavings: false },
        version: 0,
      }),
    );

    await usePreferencesStore.persist.rehydrate();

    expect(usePreferencesStore.getState().widgetShowSavings).toBe(false);
    expect(usePreferencesStore.getState().widgetShowZakat).toBe(true);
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
