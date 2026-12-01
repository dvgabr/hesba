import { useColorScheme } from 'react-native';
import { usePreferencesStore } from '@/store/preferences';
import { colors, type ThemeColors } from '@/theme';

export function useAppTheme(): { palette: ThemeColors; isDark: boolean } {
  const preference = usePreferencesStore((state) => state.theme);
  const system = useColorScheme();
  const isDark = preference === 'dark' || (preference === 'system' && system === 'dark');
  return { palette: isDark ? colors.dark : colors.light, isDark };
}
