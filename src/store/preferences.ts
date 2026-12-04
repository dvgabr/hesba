import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { DEFAULT_CURRENCY } from '@/constants/config';
import type { AppSettings, CurrencyCode, Language, ThemePreference } from '@/types';
import type { ManualRates, CurrencyRateOverride } from '@/utils/rates';
import { parseManualRates } from '@/utils/rates';

function withOverride(
  manualRates: ManualRates,
  currency: CurrencyCode,
  patch: Partial<CurrencyRateOverride>,
): ManualRates {
  const next: ManualRates = { ...manualRates };
  const merged = { ...next[currency], ...patch };
  if (merged.usdRate === undefined && merged.goldGramPriceMinor === undefined) {
    delete next[currency];
  } else {
    next[currency] = merged;
  }
  return next;
}

interface PreferencesState extends AppSettings {
  manualRates: ManualRates;
  setTheme: (theme: ThemePreference) => void;
  setCurrency: (currency: CurrencyCode) => void;
  setLanguage: (language: Language) => void;
  setHideAmounts: (hideAmounts: boolean) => void;
  toggleHideAmounts: () => void;
  setManualUsdRate: (currency: CurrencyCode, usdRate: number | undefined) => void;
  setManualGoldPrice: (currency: CurrencyCode, goldGramPriceMinor: number | undefined) => void;
  clearManualRates: (currency: CurrencyCode) => void;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      theme: 'dark',
      currency: DEFAULT_CURRENCY,
      language: 'en',
      hideAmounts: true,
      manualRates: {},
      setTheme: (theme) => set({ theme }),
      setCurrency: (currency) => set({ currency }),
      setLanguage: (language) => set({ language }),
      setHideAmounts: (hideAmounts) => set({ hideAmounts }),
      toggleHideAmounts: () => set((state) => ({ hideAmounts: !state.hideAmounts })),
      setManualUsdRate: (currency, usdRate) =>
        set((state) => ({ manualRates: withOverride(state.manualRates, currency, { usdRate }) })),
      setManualGoldPrice: (currency, goldGramPriceMinor) =>
        set((state) => ({
          manualRates: withOverride(state.manualRates, currency, { goldGramPriceMinor }),
        })),
      clearManualRates: (currency) =>
        set((state) => {
          const manualRates = { ...state.manualRates };
          delete manualRates[currency];
          return { manualRates };
        }),
    }),
    {
      name: 'family-expenses-preferences',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        theme: state.theme,
        currency: state.currency,
        language: state.language,
        hideAmounts: state.hideAmounts,
        manualRates: state.manualRates,
      }),
      merge: (persisted, current) => {
        const saved = (persisted as Partial<PreferencesState> | undefined) ?? {};
        return {
          ...current,
          theme: saved.theme ?? current.theme,
          currency: saved.currency ?? current.currency,
          language: saved.language ?? current.language,
          hideAmounts: saved.hideAmounts ?? current.hideAmounts,
          manualRates: parseManualRates(saved.manualRates),
        };
      },
    },
  ),
);
