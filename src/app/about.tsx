import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import { AppText, BackToHomeButton, Card, Screen, ScreenHeader } from '@/components/common';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import { COLORS } from '@/theme';

export default function AboutScreen() {
  const t = useStrings();
  const { palette } = useAppTheme();

  return (
    <Screen testID="about-screen">
      <BackToHomeButton returnTo="/(tabs)/settings" />
      <ScreenHeader title={t.aboutUs} subtitle={t.tagline} eyebrow={t.settings} />

      <Card className="mb-4" tint={COLORS.rose}>
        <View className="flex-row items-start gap-3">
          <View
            className="h-11 w-11 items-center justify-center rounded-2xl"
            style={{ backgroundColor: `${COLORS.rose}1A` }}
          >
            <Ionicons name="heart-outline" size={22} color={COLORS.rose} />
          </View>
          <View className="min-w-0 flex-1">
            <AppText variant="heading" className="text-[16px]">
              {t.motherDedicationTitle}
            </AppText>
            <AppText variant="body" muted className="mt-1 text-[13px] leading-5">
              {t.motherDedication}
            </AppText>
          </View>
        </View>
      </Card>

      <Card className="mb-4" tint={palette.primary}>
        <View className="flex-row items-center gap-3">
          <View
            className="h-11 w-11 items-center justify-center rounded-2xl"
            style={{ backgroundColor: `${palette.primary}14` }}
          >
            <Ionicons name="wallet-outline" size={22} color={palette.primary} />
          </View>
          <View className="min-w-0 flex-1">
            <AppText variant="heading" className="text-[16px]">
              {t.appName}
            </AppText>
            <AppText variant="caption" muted className="mt-0.5 text-[12px]">
              {t.tagline}
            </AppText>
          </View>
        </View>
      </Card>
    </Screen>
  );
}
