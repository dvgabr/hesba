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
  setShowSavingsOnHome: (show: boolean) => void;
  setShowZakatOnHome: (show: boolean) => void;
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
      // Both cards are opt-out: a fresh install keeps the familiar dashboard,
      // and anyone who does not track savings or Zakat can hide the cards.
      showSavingsOnHome: true,
      showZakatOnHome: true,
      setTheme: (theme) => set({ theme }),
      setCurrency: (currency) => set({ currency }),
      setLanguage: (language) => set({ language }),
      setHideAmounts: (hideAmounts) => set({ hideAmounts }),
      toggleHideAmounts: () => set((state) => ({ hideAmounts: !state.hideAmounts })),
      setLiveRates: (liveRates) => set({ liveRates }),
      setShowSavingsOnHome: (showSavingsOnHome) => set({ showSavingsOnHome }),
      setShowZakatOnHome: (showZakatOnHome) => set({ showZakatOnHome }),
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
        showSavingsOnHome: state.showSavingsOnHome,
        showZakatOnHome: state.showZakatOnHome,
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
          // Older installs never stored these, so both default to visible.
          showSavingsOnHome: saved.showSavingsOnHome ?? current.showSavingsOnHome,
          showZakatOnHome: saved.showZakatOnHome ?? current.showZakatOnHome,
        };
      },
    },
  ),
);
