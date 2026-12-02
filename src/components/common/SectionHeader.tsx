import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from './AppText';
import { useAppTheme } from '@/hooks/useAppTheme';

type SectionIconName = ComponentProps<typeof Ionicons>['name'];

interface SectionHeaderProps {
  title: string;
  icon?: SectionIconName;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function SectionHeader({ title, icon, actionLabel, onAction, className = 'mb-3' }: SectionHeaderProps) {
  const { palette } = useAppTheme();

  return (
    <View className={`flex-row items-center justify-between gap-3 ${className}`}>
      <View className="min-w-0 flex-1 flex-row items-center gap-2">
        {icon ? (
          <View
            accessible={false}
            testID={`section-icon-${title}`}
            className="h-8 w-8 shrink-0 items-center justify-center rounded-lg"
            style={{ backgroundColor: `${palette.primary}1F` }}
          >
            <Ionicons name={icon} size={16} color={palette.primary} />
          </View>
        ) : null}
        <AppText variant="heading" className="min-w-0 flex-1" numberOfLines={1}>
          {title}
        </AppText>
      </View>
      {actionLabel && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} hitSlop={8}>
          <AppText variant="caption" className="font-semibold" style={{ color: palette.primary }}>
            {actionLabel}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}
