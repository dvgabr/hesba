import type { ComponentProps } from 'react';

import { Ionicons } from '@expo/vector-icons';

import { AppText } from './AppText';
import { Card } from './Card';
import { IconBadge } from './IconBadge';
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

/**
 * Compact metric card used on Home and Expenses. Values are allowed to wrap to
 * two lines and shrink slightly, because amounts and category names are longer
 * than the tile in Arabic and with three-letter currencies.
 */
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

  return (
    <Card
      tint={tint}
      onPress={onPress}
      testID={testID}
      className={`min-h-27 ${className}`}
    >
      <IconBadge icon={icon} color={accent} size="sm" />

      <AppText variant="caption" muted numberOfLines={2} className="mt-2.5 text-[12px]">
        {label}
      </AppText>

      <AppText
        variant="heading"
        numberOfLines={2}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        className={size === 'md' ? 'mt-1 text-[16px]' : 'mt-1 text-[20px]'}
      >
        {value}
      </AppText>

      {hint ? (
        <AppText variant="caption" muted numberOfLines={2} className="mt-0.5 text-[12px]">
          {hint}
        </AppText>
      ) : null}
    </Card>
  );
}
