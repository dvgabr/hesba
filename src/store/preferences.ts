import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { DEFAULT_CURRENCY } from '@/constants/config';
import type { AppSettings, CurrencyCode, ThemePreference } from '@/types';

interface PreferencesState extends AppSettings {
  setTheme: (theme: ThemePreference) => void;
  setCurrency: (currency: CurrencyCode) => void;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      theme: 'system',
      currency: DEFAULT_CURRENCY,
      setTheme: (theme) => set({ theme }),
      setCurrency: (currency) => set({ currency }),
    }),
    {
      name: 'family-expenses-preferences',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        theme: state.theme,
        currency: state.currency,
      }),
      merge: (persisted, current) => {
        const saved = (persisted as Partial<AppSettings> | undefined) ?? {};
        return {
          ...current,
          theme: saved.theme ?? current.theme,
          currency: saved.currency ?? current.currency,
        };
      },
    },
  ),
);
