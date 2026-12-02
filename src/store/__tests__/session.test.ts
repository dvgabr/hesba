import AsyncStorage from '@react-native-async-storage/async-storage';

import { useSessionStore } from '../session';

const mockStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    // The first read never resolves, modelling a slow native bridge.
    getItem: jest.fn(() => new Promise<string | null>(() => {})),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStore.set(key, value);
    }),
    removeItem: jest.fn(async (key: string) => {
      mockStore.delete(key);
    }),
  },
}));

describe('session profile hydration', () => {
  it('does not report ready before the stored name has been read', async () => {
    // A slow AsyncStorage read must not look like a first launch.
    expect(useSessionStore.getState().ready).toBe(false);
    expect(useSessionStore.getState().session.displayName).toBe('');

    mockStore.set(
      'family-expenses-local-profile',
      JSON.stringify({ state: { session: { displayName: 'Ahmed' } }, version: 0 }),
    );
    (AsyncStorage.getItem as jest.Mock).mockImplementation(
      async (key: string) => mockStore.get(key) ?? null,
    );
    await useSessionStore.persist.rehydrate();

    expect(useSessionStore.getState().ready).toBe(true);
    expect(useSessionStore.getState().session.displayName).toBe('Ahmed');
  });
});
