import { Pressable } from 'react-native';

import { AppText, IconBadge, type IoniconName } from '@/components/common';

export function ZakatQuickAction({
  label,
  icon,
  tint,
  onPress,
  testID,
}: {
  label: string;
  icon: IoniconName;
  tint: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      testID={testID}
      className="min-w-0 flex-1 items-center gap-1.5 rounded-2xl border px-1.5 py-2.5 active:opacity-70"
      style={{ borderColor: `${tint}33`, backgroundColor: `${tint}0A` }}
    >
      <IconBadge icon={icon} color={tint} size="md" />
      <AppText variant="caption" className="text-center text-[11px] font-medium" numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}
