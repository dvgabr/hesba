import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { View, type ViewProps } from 'react-native';

import { useAppTheme } from '@/hooks/useAppTheme';

export type IoniconName = ComponentProps<typeof Ionicons>['name'];

type BadgeSize = 'sm' | 'md' | 'lg' | 'xl';

interface IconBadgeProps extends Omit<ViewProps, 'children'> {
  icon: IoniconName;
  /** Usually the category, status or module color. Defaults to the brand color. */
  color?: string;
  size?: BadgeSize;
  shape?: 'rounded' | 'circle';
  /** Override the automatic `color + alpha` background. */
  background?: string;
  className?: string;
}

const DIMENSION: Record<BadgeSize, number> = { sm: 32, md: 40, lg: 44, xl: 48 };

/**
 * The icon tile that appears next to nearly every row in the app. Keeping one
 * implementation means radii, icon scale and tint strength stay consistent.
 */
export function IconBadge({
  icon,
  color,
  size = 'md',
  shape = 'rounded',
  background,
  className = '',
  style,
  ...props
}: IconBadgeProps) {
  const { palette } = useAppTheme();
  const tint = color ?? palette.primary;
  const dimension = DIMENSION[size];

  return (
    <View
      accessible={false}
      className={`shrink-0 items-center justify-center ${className}`}
      style={[
        {
          width: dimension,
          height: dimension,
          borderRadius: shape === 'circle' ? dimension / 2 : Math.round(dimension * 0.32),
          backgroundColor: background ?? `${tint}1A`,
        },
        style,
      ]}
      {...props}
    >
      <Ionicons name={icon} size={Math.round(dimension * 0.46)} color={tint} />
    </View>
  );
}
