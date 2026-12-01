import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { DEFAULT_CURRENCY } from '@/constants/config';
import type { AppSettings, CurrencyCode, Language, ThemePreference } from '@/types';

interface PreferencesState extends AppSettings {
  setTheme: (theme: ThemePreference) => void;
  setCurrency: (currency: CurrencyCode) => void;
  setLanguage: (language: Language) => void;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      theme: 'system',
      currency: DEFAULT_CURRENCY,
      language: 'en',
      setTheme: (theme) => set({ theme }),
      setCurrency: (currency) => set({ currency }),
      setLanguage: (language) => set({ language }),
    }),
    {
      name: 'family-expenses-preferences',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        theme: state.theme,
        currency: state.currency,
        language: state.language,
      }),
      merge: (persisted, current) => {
        const saved = (persisted as Partial<AppSettings> | undefined) ?? {};
        return {
          ...current,
          theme: saved.theme ?? current.theme,
          currency: saved.currency ?? current.currency,
          language: saved.language ?? current.language,
        };
      },
    },
  ),
);
