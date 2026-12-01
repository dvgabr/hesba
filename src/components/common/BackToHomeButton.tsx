import { router } from 'expo-router';
import { Pressable } from 'react-native';

import { AppText } from './AppText';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';

/** Consistent escape hatch on every detail screen. */
export function BackToHomeButton({ testID }: { testID?: string }) {
  const t = useStrings();
  const { palette } = useAppTheme();

  return (
    <Pressable
      testID={testID ?? 'back-to-home-button'}
      accessibilityRole="button"
      accessibilityLabel={t.backToHome}
      onPress={() => router.navigate('/(tabs)/home')}
      className="mb-4 flex-row items-center gap-2 self-start rounded-full border px-3 py-2 active:opacity-70"
      style={{ borderColor: palette.border, backgroundColor: palette.surface }}
    >
      <AppText variant="caption" style={{ color: palette.primary }}>
        ‹
      </AppText>
      <AppText variant="caption" style={{ color: palette.text }}>
        {t.backToHome}
      </AppText>
    </Pressable>
  );
}
