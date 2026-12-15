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
  setAppLock: (appLock: boolean) => void;
  setReminders: (reminders: boolean) => void;
  setHomeShowSavings: (show: boolean) => void;
  setHomeShowZakat: (show: boolean) => void;
  setHomeShowTrend: (show: boolean) => void;
  setHomeShowCategory: (show: boolean) => void;
  setHomeShowDues: (show: boolean) => void;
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
      // Off until the owner turns it on: a lock that appears by surprise after
      // an update is worse than the risk it removes.
      appLock: false,
      // Reminders ask the OS for permission, so they stay off until asked for.
      reminders: false,
      // Dashboard sections are opt-out too, so the home screen keeps its
      // original layout until the user hides something.
      homeShowSavings: true,
      homeShowZakat: true,
      homeShowTrend: true,
      homeShowCategory: true,
      homeShowDues: true,
      setTheme: (theme) => set({ theme }),
      setCurrency: (currency) => set({ currency }),
      setLanguage: (language) => set({ language }),
      setHideAmounts: (hideAmounts) => set({ hideAmounts }),
      toggleHideAmounts: () => set((state) => ({ hideAmounts: !state.hideAmounts })),
      setLiveRates: (liveRates) => set({ liveRates }),
      setAppLock: (appLock) => set({ appLock }),
      setReminders: (reminders) => set({ reminders }),
      setHomeShowSavings: (homeShowSavings) => set({ homeShowSavings }),
      setHomeShowZakat: (homeShowZakat) => set({ homeShowZakat }),
      setHomeShowTrend: (homeShowTrend) => set({ homeShowTrend }),
      setHomeShowCategory: (homeShowCategory) => set({ homeShowCategory }),
      setHomeShowDues: (homeShowDues) => set({ homeShowDues }),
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
        appLock: state.appLock,
        reminders: state.reminders,
        homeShowSavings: state.homeShowSavings,
        homeShowZakat: state.homeShowZakat,
        homeShowTrend: state.homeShowTrend,
        homeShowCategory: state.homeShowCategory,
        homeShowDues: state.homeShowDues,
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
          appLock: saved.appLock ?? current.appLock,
          reminders: saved.reminders ?? current.reminders,
          homeShowSavings: saved.homeShowSavings ?? current.homeShowSavings,
          homeShowZakat: saved.homeShowZakat ?? current.homeShowZakat,
          homeShowTrend: saved.homeShowTrend ?? current.homeShowTrend,
          homeShowCategory: saved.homeShowCategory ?? current.homeShowCategory,
          homeShowDues: saved.homeShowDues ?? current.homeShowDues,
        };
      },
    },
  ),
);
