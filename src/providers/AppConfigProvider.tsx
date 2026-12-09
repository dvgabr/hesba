import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { useColorScheme } from 'react-native';

import { getStrings, type Strings } from '@/localization';
import { usePreferencesStore } from '@/store/preferences';
import { colors, type ThemeColors } from '@/theme';
import { setDateFormatLanguage } from '@/utils/dates';
import type { Language } from '@/types';

export interface AppConfig {
  palette: ThemeColors;
  isDark: boolean;
  language: Language;
  strings: Strings;
  isRtl: boolean;
}

const AppConfigContext = createContext<AppConfig | null>(null);

/**
 * Theme and language are resolved once near the root. Text nodes used to
 * subscribe to the preference store (and `useColorScheme`) individually, which
 * meant hundreds of native subscriptions on a single screen. Consumers now read
 * a context value that only changes when the user actually switches theme or
 * language.
 */
export function AppConfigProvider({ children }: { children: ReactNode }) {
  const theme = usePreferencesStore((state) => state.theme);
  const language = usePreferencesStore((state) => state.language);
  const systemScheme = useColorScheme();
  const isDark = theme === 'dark' || (theme === 'system' && systemScheme === 'dark');

  const value = useMemo<AppConfig>(() => {
    // Dates are formatted deep inside shared helpers, so the active language is
    // published here instead of being threaded through every component.
    setDateFormatLanguage(language);
    return {
      palette: isDark ? colors.dark : colors.light,
      isDark,
      language,
      strings: getStrings(language),
      isRtl: language === 'ar',
    };
  }, [isDark, language]);

  return <AppConfigContext.Provider value={value}>{children}</AppConfigContext.Provider>;
}

/** Internal accessor used by the public theme/language hooks. */
export function useAppConfigContext(): AppConfig | null {
  return useContext(AppConfigContext);
}
