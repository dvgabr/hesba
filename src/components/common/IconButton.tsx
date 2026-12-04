import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable, type PressableProps } from 'react-native';

import { useAppTheme } from '@/hooks/useAppTheme';

type IconName = ComponentProps<typeof Ionicons>['name'];

interface IconButtonProps extends Omit<PressableProps, 'children'> {
  icon: IconName;
  label: string;
  tone?: 'default' | 'primary' | 'danger' | 'warning';
  size?: 'sm' | 'md';
  filled?: boolean;
  className?: string;
}

const boxSize = { sm: 36, md: 44 } as const;

/** Comfortable 44pt touch targets for row-level actions. */
export function IconButton({
  icon,
  label,
  tone = 'default',
  size = 'md',
  filled = true,
  className = '',
  ...props
}: IconButtonProps) {
  const { palette } = useAppTheme();
  const color =
    tone === 'danger'
      ? palette.danger
      : tone === 'warning'
        ? palette.warning
        : tone === 'primary'
          ? palette.primary
          : palette.textMuted;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      className={`items-center justify-center rounded-full active:opacity-70 ${className}`}
      style={{
        width: boxSize[size],
        height: boxSize[size],
        backgroundColor: filled ? `${color}16` : 'transparent',
      }}
      {...props}
    >
      <Ionicons name={icon} size={size === 'sm' ? 17 : 19} color={color} />
    </Pressable>
  );
}
