import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { DEFAULT_CURRENCY } from '@/constants/config';
import type { AppSettings, CurrencyCode, Language, ThemePreference } from '@/types';

interface PreferencesState extends AppSettings {
  setTheme: (theme: ThemePreference) => void;
  setCurrency: (currency: CurrencyCode) => void;
  setLanguage: (language: Language) => void;
  setHideAmounts: (hideAmounts: boolean) => void;
  toggleHideAmounts: () => void;
  setLiveRates: (liveRates: boolean) => void;
  setWidgetShowSavings: (show: boolean) => void;
  setWidgetShowZakat: (show: boolean) => void;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      theme: 'light',
      currency: DEFAULT_CURRENCY,
      language: 'en',
      // The first screen used to hide the number the app exists for.
      hideAmounts: false,
      liveRates: true,
      // Both widget sections are opt-out: an install that never opens
      // Settings still gets the complete summary.
      widgetShowSavings: true,
      widgetShowZakat: true,
      setTheme: (theme) => set({ theme }),
      setCurrency: (currency) => set({ currency }),
      setLanguage: (language) => set({ language }),
      setHideAmounts: (hideAmounts) => set({ hideAmounts }),
      toggleHideAmounts: () => set((state) => ({ hideAmounts: !state.hideAmounts })),
      setLiveRates: (liveRates) => set({ liveRates }),
      setWidgetShowSavings: (widgetShowSavings) => set({ widgetShowSavings }),
      setWidgetShowZakat: (widgetShowZakat) => set({ widgetShowZakat }),
    }),
    {
      name: 'family-expenses-preferences',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        theme: state.theme,
        currency: state.currency,
        language: state.language,
        hideAmounts: state.hideAmounts,
        liveRates: state.liveRates,
        widgetShowSavings: state.widgetShowSavings,
        widgetShowZakat: state.widgetShowZakat,
      }),
      merge: (persisted, current) => {
        const saved = (persisted as Partial<AppSettings> | undefined) ?? {};
        return {
          ...current,
          theme: saved.theme ?? current.theme,
          currency: saved.currency ?? current.currency,
          language: saved.language ?? current.language,
          hideAmounts: saved.hideAmounts ?? current.hideAmounts,
          // Turning live rates off is a privacy choice and must survive a restart.
          liveRates: saved.liveRates ?? current.liveRates,
          // Older installs never stored these, so both sections stay visible.
          widgetShowSavings: saved.widgetShowSavings ?? current.widgetShowSavings,
          widgetShowZakat: saved.widgetShowZakat ?? current.widgetShowZakat,
        };
      },
    },
  ),
);
