import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Pressable, type PressableProps, View } from 'react-native';

import { AppText } from './AppText';
import { useAppTheme } from '@/hooks/useAppTheme';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface PrimaryButtonProps extends Omit<PressableProps, 'children' | 'onPress'> {
  label: string;
  onPress: () => void;
  loading?: boolean;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ComponentProps<typeof Ionicons>['name'];
  className?: string;
}

// `sm` is still a 44 pt target: it is the size used inside rows, where a
// 40 pt button next to a 36 pt icon reads as a smaller, harder-to-hit control.
const sizeClass: Record<ButtonSize, string> = {
  sm: 'min-h-11 px-4 py-2',
  md: 'min-h-12 px-5 py-3',
  lg: 'min-h-14 px-6 py-4',
};

export function PrimaryButton({
  label,
  onPress,
  loading = false,
  variant = 'primary',
  size = 'md',
  icon,
  disabled,
  testID,
  className = '',
  ...props
}: PrimaryButtonProps) {
  const { palette } = useAppTheme();
  const inactive = disabled === true || loading;

  const background = (() => {
    if (inactive) return variant === 'ghost' ? 'transparent' : palette.surfaceMuted;
    if (variant === 'primary') return palette.primary;
    if (variant === 'danger') return palette.danger;
    if (variant === 'ghost') return 'transparent';
    return palette.surface;
  })();

  const borderColor = (() => {
    if (variant === 'primary' || variant === 'danger') return background;
    if (variant === 'ghost') return 'transparent';
    return palette.border;
  })();

  const textColor = inactive
    ? palette.textMuted
    : variant === 'primary'
      ? palette.onPrimary
      : variant === 'danger'
        ? '#FFFFFF'
        : palette.primary;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      className={`items-center justify-center rounded-xl border active:opacity-80 ${sizeClass[size]} ${className}`}
      style={{ backgroundColor: background, borderColor }}
      {...props}
    >
      <View className="flex-row items-center justify-center gap-2">
        {loading ? (
          <ActivityIndicator size="small" color={textColor} />
        ) : icon ? (
          <Ionicons name={icon} size={size === 'sm' ? 16 : 19} color={textColor} />
        ) : null}
        <AppText
          className={`text-center ${size === 'sm' ? 'text-[13px]' : 'text-[15px]'} font-semibold`}
          numberOfLines={1}
          style={{ color: textColor }}
        >
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}
