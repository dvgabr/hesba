import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { LOCAL_HOUSEHOLD_ID, LOCAL_USER_ID } from '@/services/local/db';
import type { Session } from '@/types';

interface SessionState {
  ready: boolean;
  session: Session;
  error: string | null;
  /** Resolves once the profile write has been flushed to AsyncStorage. */
  setDisplayName: (displayName: string) => Promise<void>;
  setError: (error: string | null) => void;
}

const defaultSession: Session = {
  uid: LOCAL_USER_ID,
  displayName: '',
  // Single-device app: the local user has full access to their own data.
  role: 'admin',
  householdId: LOCAL_HOUSEHOLD_ID,
  householdName: 'My household',
};

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      // AsyncStorage reads go over the native bridge. Until that read finishes
      // `session` is still the empty default, so the app must not treat the
      // missing name as "first launch" and route to the welcome screen.
      ready: false,
      session: defaultSession,
      error: null,
      setDisplayName: (displayName) =>
        // The persist middleware's `set` returns the storage write promise;
        // awaiting it lets callers show a saving state until it is durable.
        set((state) => ({ session: { ...state.session, displayName } })) as unknown as Promise<void>,
      setError: (error) => set({ error }),
    }),
    {
      name: 'family-expenses-local-profile',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ session: state.session }),
      merge: (persisted, current) => {
        const saved = (persisted as Partial<SessionState> | undefined)?.session;
        return {
          ...current,
          session: saved ? { ...defaultSession, ...saved, role: 'admin' } : defaultSession,
        };
      },
      // Runs after the persisted profile has been merged (or after a failed /
      // empty read). This is the only point where `session` is trustworthy.
      onRehydrateStorage: () => () => {
        useSessionStore.setState({ ready: true });
      },
    },
  ),
);
