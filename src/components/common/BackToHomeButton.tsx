import { Ionicons } from '@expo/vector-icons';
import { router, useCanGoBack, type Href } from 'expo-router';
import { Pressable } from 'react-native';

import { AppText } from './AppText';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage, useStrings } from '@/hooks/useStrings';

interface BackToHomeButtonProps {
  testID?: string;
  /**
   * Explicit screen to return to when the previous screen lives in another tab
   * stack. Cross-tab pushes do not keep their source in the tab history, so the
   * destination has to carry the path it came from.
   */
  returnTo?: Href;
}

/** History-aware escape hatch on every detail screen. */
export function BackToHomeButton({ testID, returnTo }: BackToHomeButtonProps) {
  const t = useStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const canGoBack = useCanGoBack();

  const goBack = () => {
    if (returnTo) {
      router.push(returnTo);
      return;
    }
    if (canGoBack) {
      router.back();
      return;
    }
    // Opened directly (for example from a deep link) with no history to follow.
    router.replace('/(tabs)/home');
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
