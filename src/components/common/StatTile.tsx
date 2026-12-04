import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from './AppText';
import { useAppTheme } from '@/hooks/useAppTheme';

type IconName = ComponentProps<typeof Ionicons>['name'];

interface StatTileProps {
  icon: IconName;
  label: string;
  value: string;
  hint?: string;
  tint?: string;
  onPress?: () => void;
  testID?: string;
  className?: string;
  /** `md` keeps long values (product or category names) from dominating. */
  size?: 'md' | 'lg';
}

/** Compact metric card used on Home and Expenses. */
export function StatTile({
  icon,
  label,
  value,
  hint,
  tint,
  onPress,
  testID,
  className = '',
  size = 'lg',
}: StatTileProps) {
  const { palette } = useAppTheme();
  const accent = tint ?? palette.primary;

  const body = (
    <View
      className={`min-h-[104px] rounded-2xl border p-4 ${className}`}
      style={{ backgroundColor: palette.surface, borderColor: palette.border }}
    >
      <View className="flex-row items-center gap-2">
        <View
          className="h-8 w-8 items-center justify-center rounded-lg"
          style={{ backgroundColor: `${accent}1A` }}
        >
          <Ionicons name={icon} size={16} color={accent} />
        </View>
        <AppText variant="caption" muted numberOfLines={1} className="flex-1">
          {label}
        </AppText>
      </View>
      <AppText
        variant="heading"
        numberOfLines={1}
        className={size === 'md' ? 'mt-3 text-[15px]' : 'mt-3 text-[20px]'}
      >
        {value}
      </AppText>
      {hint ? (
        <AppText variant="caption" muted numberOfLines={1} className="mt-0.5 text-[12px]">
          {hint}
        </AppText>
      ) : null}
    </View>
  );

  if (!onPress) return <View testID={testID}>{body}</View>;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      className="active:opacity-80"
    >
      {body}
    </Pressable>
  );
}
