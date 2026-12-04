import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable, View, type ViewProps } from 'react-native';

import { AppText } from './AppText';
import { Skeleton } from './Skeleton';
import { useAppTheme } from '@/hooks/useAppTheme';

type StateKind = 'neutral' | 'empty' | 'loading' | 'error';
type IconName = ComponentProps<typeof Ionicons>['name'];

interface StatePanelProps extends Omit<ViewProps, 'children'> {
  title: string;
  message?: string;
  kind?: StateKind;
  actionLabel?: string;
  onAction?: () => void;
  icon?: IconName;
  className?: string;
}

const defaultIcon: Record<StateKind, IconName> = {
  neutral: 'information-circle-outline',
  empty: 'sparkles-outline',
  loading: 'time-outline',
  error: 'alert-circle-outline',
};

export function StatePanel({
  title,
  message,
  kind = 'neutral',
  actionLabel,
  onAction,
  icon,
  style,
  className = '',
  ...props
}: StatePanelProps) {
  const { palette } = useAppTheme();
  const isError = kind === 'error';
  const accent = isError ? palette.danger : palette.primary;

  return (
    <View
      {...props}
      className={`rounded-2xl border p-5 ${className}`}
      style={[
        {
          backgroundColor: isError ? `${palette.danger}0D` : palette.surface,
          borderColor: isError ? `${palette.danger}55` : palette.border,
        },
        style,
      ]}
    >
      <View className="flex-row items-start gap-3">
        <View
          className="h-10 w-10 items-center justify-center rounded-xl"
          style={{ backgroundColor: `${accent}18` }}
        >
          <Ionicons
            name={kind === 'loading' ? 'hourglass-outline' : icon ?? defaultIcon[kind]}
            size={20}
            color={accent}
          />
        </View>
        <View className="min-w-0 flex-1">
          <AppText variant="heading">{title}</AppText>
          {message ? (
            <AppText variant="caption" muted className="mt-1">
              {message}
            </AppText>
          ) : null}
          {kind === 'loading' ? (
            <View className="mt-3 gap-2">
              <Skeleton width="85%" height={10} />
              <Skeleton width="60%" height={10} />
            </View>
          ) : null}
          {actionLabel && onAction ? (
            <Pressable
              className="mt-3 self-start rounded-full px-3 py-2 active:opacity-70"
              style={{ backgroundColor: `${accent}16` }}
              onPress={onAction}
              accessibilityRole="button"
              accessibilityLabel={actionLabel}
            >
              <AppText variant="caption" className="font-semibold" style={{ color: accent }}>
                {actionLabel}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}
