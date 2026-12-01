import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { LOCAL_HOUSEHOLD_ID, LOCAL_USER_ID } from '@/services/local/db';
import type { Session } from '@/types';

interface SessionState {
  ready: boolean;
  session: Session;
  error: string | null;
  setDisplayName: (displayName: string) => void;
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
      ready: true,
      session: defaultSession,
      error: null,
      setDisplayName: (displayName) =>
        set((state) => ({ session: { ...state.session, displayName } })),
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
    },
  ),
);
