import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from './AppText';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage } from '@/hooks/useStrings';

type SectionIconName = ComponentProps<typeof Ionicons>['name'];

interface SectionHeaderProps {
  title: string;
  icon?: SectionIconName;
  /** Accent for the icon and action; defaults to the theme primary color. */
  tint?: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function SectionHeader({
  title,
  icon,
  tint,
  actionLabel,
  onAction,
  className = 'mb-3',
}: SectionHeaderProps) {
  const { palette } = useAppTheme();
  const language = useLanguage();
  const accent = tint ?? palette.primary;

  return (
    <View className={`flex-row items-center justify-between gap-3 ${className}`}>
      <View className="min-w-0 flex-1 flex-row items-center gap-2">
        {icon ? (
          <View
            accessible={false}
            testID={`section-icon-${title}`}
            className="h-7 w-7 shrink-0 items-center justify-center rounded-lg"
            style={{ backgroundColor: `${accent}18` }}
          >
            <Ionicons name={icon} size={15} color={accent} />
          </View>
        ) : null}
        <AppText variant="heading" className="min-w-0 flex-1" numberOfLines={1}>
          {title}
        </AppText>
      </View>
      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          hitSlop={8}
          onPress={onAction}
          className="flex-row items-center gap-1 rounded-full px-2 py-1 active:opacity-70"
        >
          <AppText variant="caption" className="font-semibold" style={{ color: accent }}>
            {actionLabel}
          </AppText>
          <Ionicons
            name={language === 'ar' ? 'chevron-back' : 'chevron-forward'}
            size={13}
            color={accent}
          />
        </Pressable>
      ) : null}
    </View>
  );
}
