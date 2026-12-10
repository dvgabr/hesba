import { Ionicons } from '@expo/vector-icons';
import { usePathname, type Href } from 'expo-router';
import { Pressable } from 'react-native';

import { AppText } from './AppText';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import { goBackTo } from '@/utils/navigation';

interface BackToHomeButtonProps {
  testID?: string;
  /**
   * Explicit screen to return to. Detail screens pass their logical parent so
   * back navigation stays deterministic even when the screen was opened from
   * another tab or from a deep link.
   */
  returnTo?: Href;
}

const TAB_ROOTS: Record<string, Href> = {
  home: '/(tabs)/home',
  list: '/(tabs)/list',
  'quick-add': '/(tabs)/quick-add',
  product: '/(tabs)/product',
  expenses: '/(tabs)/expenses',
  savings: '/(tabs)/savings',
  settings: '/(tabs)/settings',
  dues: '/(tabs)/dues',
  zakat: '/(tabs)/zakat',
};

/**
 * First real path segment -> the root screen of the stack that owns it.
 * Expo Router may or may not include the `(tabs)` group in `usePathname`, so
 * group segments are skipped instead of being mistaken for a tab name.
 */
function tabRoot(pathname: string): Href {
  const first = pathname
    .split('/')
    .filter(Boolean)
    .find((segment) => !segment.startsWith('('));
  return (first && TAB_ROOTS[first]) || '/(tabs)/home';
}

/** History-aware escape hatch on every detail screen. */
export function BackToHomeButton({ testID, returnTo }: BackToHomeButtonProps) {
  const t = useStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const pathname = usePathname();

  const goBack = () => {
    goBackTo(returnTo ?? tabRoot(pathname), { from: pathname });
  };

  return (
    <Pressable
      testID={testID ?? 'back-to-home-button'}
      accessibilityRole="button"
      accessibilityLabel={t.back}
      onPress={goBack}
      className="mb-4 flex-row items-center gap-2 self-start rounded-full border px-3 py-2 active:opacity-70"
      style={{ borderColor: palette.border, backgroundColor: palette.surface }}
    >
      <Ionicons
        name={language === 'ar' ? 'chevron-forward' : 'chevron-back'}
        size={14}
        color={palette.primary}
      />
      <AppText variant="caption" style={{ color: palette.text }}>
        {t.back}
      </AppText>
    </Pressable>
  );
}
