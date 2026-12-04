import { useAppConfigContext } from '@/providers/AppConfigProvider';
import { usePreferencesStore } from '@/store/preferences';
import { colors, type ThemeColors } from '@/theme';

const LIGHT = { palette: colors.light, isDark: false } as const;

/**
 * Theme values come from the root provider so individual text nodes do not
 * each subscribe to the preference store. The fallback keeps components
 * usable in isolation (tests, storybook-style previews).
 */
export function useAppTheme(): { palette: ThemeColors; isDark: boolean } {
  const config = useAppConfigContext();
  if (config) return { palette: config.palette, isDark: config.isDark };

  const theme = usePreferencesStore.getState().theme;
  const isDark = theme === 'dark';
  return isDark ? { palette: colors.dark, isDark } : LIGHT;
}
