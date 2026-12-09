import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { AppText, BackToHomeButton, Card, Screen, ScreenHeader } from '@/components/common';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import { COLORS } from '@/theme';

export default function PrivacyScreen() {
  const t = useStrings();
  const { palette } = useAppTheme();

  return (
    <Screen testID="privacy-screen">
      <BackToHomeButton returnTo="/(tabs)/settings" />
      <ScreenHeader title={t.privacy} subtitle={t.privacyTitle} eyebrow={t.settings} />

      <Card className="mb-4" tint={COLORS.emerald}>
        <View className="flex-row items-start gap-3">
          <View
            className="h-11 w-11 items-center justify-center rounded-2xl"
            style={{ backgroundColor: `${COLORS.emerald}1A` }}
          >
            <Ionicons name="shield-checkmark-outline" size={22} color={COLORS.emerald} />
          </View>
          <View className="min-w-0 flex-1">
            <AppText variant="heading" className="text-[16px]">
              {t.privacyTitle}
            </AppText>
            <AppText variant="body" muted className="mt-1 text-[13px] leading-5">
              {t.privacySummary}
            </AppText>
          </View>
        </View>
      </Card>

      <Card className="mb-4" padded={false}>
        <View className="flex-row gap-3 p-4">
          <View
            className="mt-0.5 h-9 w-9 items-center justify-center rounded-xl"
            style={{ backgroundColor: `${palette.primary}14` }}
          >
            <Ionicons name="phone-portrait-outline" size={18} color={palette.primary} />
          </View>
          <View className="min-w-0 flex-1">
            <AppText variant="heading" className="text-[15px]">
              {t.privacyLocalTitle}
            </AppText>
            <AppText variant="caption" muted className="mt-1 text-[12px] leading-5">
              {t.privacyLocalBody}
            </AppText>
            <AppText className="mt-3">
              {t.privacyVoiceBody}
            </AppText>
          </View>
        </View>
        <View className="mx-4 h-px" style={{ backgroundColor: palette.border }} />
        <View className="flex-row gap-3 p-4">
          <View
            className="mt-0.5 h-9 w-9 items-center justify-center rounded-xl"
            style={{ backgroundColor: `${COLORS.emerald}14` }}
          >
            <Ionicons name="eye-off-outline" size={18} color={COLORS.emerald} />
          </View>
          <View className="min-w-0 flex-1">
            <AppText variant="heading" className="text-[15px]">
              {t.privacyNoCollectionTitle}
            </AppText>
            <AppText variant="caption" muted className="mt-1 text-[12px] leading-5">
              {t.privacyNoCollectionBody}
            </AppText>
          </View>
        </View>
      </Card>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.contactUs}
        onPress={() => router.push('/contact')}
        className="mb-4 flex-row items-center gap-3 rounded-2xl border px-4 py-3.5 active:opacity-70"
        style={{ borderColor: palette.border, backgroundColor: palette.surface }}
        testID="privacy-contact-link"
      >
        <View
          className="h-10 w-10 items-center justify-center rounded-xl"
          style={{ backgroundColor: `${palette.primary}14` }}
        >
          <Ionicons name="chatbubble-ellipses-outline" size={19} color={palette.primary} />
        </View>
        <View className="min-w-0 flex-1">
          <AppText variant="heading" className="text-[15px]">
            {t.contactUs}
          </AppText>
          <AppText variant="caption" muted className="mt-0.5 text-[12px]" numberOfLines={1}>
            {t.contactUsHint}
          </AppText>
        </View>
        <Ionicons name="chevron-forward" size={17} color={palette.textMuted} />
      </Pressable>
    </Screen>
  );
}
