import { View } from 'react-native';

import {
  AppText,
  BackToHomeButton,
  Card,
  IconBadge,
  Screen,
  ScreenHeader,
} from '@/components/common';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';

/**
 * What the automatic backup actually is.
 *
 * There is no scheduling, key or password here on purpose: the copy is the
 * Android platform's own app-data backup, taken by the OS and restored by it
 * after a reinstall. The screen says plainly where the copy lives, what
 * protects it, and what it cannot do.
 */
export default function AutomaticBackupScreen() {
  const t = useStrings();
  const { palette } = useAppTheme();

  const points = [
    { icon: 'cloud-outline' as const, text: t.autoBackupAccount },
    { icon: 'lock-closed-outline' as const, text: t.autoBackupEncryption },
    { icon: 'phone-portrait-outline' as const, text: t.autoBackupAndroidOnly },
  ];

  return (
    <Screen testID="automatic-backup-screen">
      <BackToHomeButton returnTo="/(tabs)/settings" />
      <ScreenHeader title={t.autoBackup} subtitle={t.autoBackupHint} eyebrow={t.settings} />

      <Card className="mb-5">
        <View className="gap-4">
          {points.map((point) => (
            <View key={point.icon} className="flex-row items-start gap-3">
              <IconBadge icon={point.icon} color={palette.primary} size="sm" />
              <AppText variant="caption" muted className="min-w-0 flex-1 text-[12px]">
                {point.text}
              </AppText>
            </View>
          ))}
        </View>
      </Card>

      <Card className="mb-4">
        <AppText variant="caption" muted className="text-[12px]">
          {t.autoBackupManualHint}
        </AppText>
      </Card>
    </Screen>
  );
}
