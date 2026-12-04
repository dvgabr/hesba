import type { ReactNode } from 'react';

import { Pressable, View, type ViewProps } from 'react-native';

import { useAppTheme } from '@/hooks/useAppTheme';

type CardVariant = 'solid' | 'muted' | 'accent';

interface CardProps extends Omit<ViewProps, 'children' | 'onPress'> {
  children: ReactNode;
  onPress?: () => void;
  /** Set false for list containers that manage their own row padding. */
  padded?: boolean;
  variant?: CardVariant;
  /**
   * Accent for this card (usually a category or status color). The surface and
   * border are tinted with it, which keeps long lists scannable without adding
   * extra elements.
   */
  tint?: string;
  className?: string;
}

/** Hex colors in the palette are 6-digit, so appending alpha yields #RRGGBBAA. */
export function withAlpha(color: string, alpha: string): string {
  return /^#[0-9a-f]{6}$/i.test(color) ? `${color}${alpha}` : color;
}

export function Card({
  children,
  onPress,
  padded = true,
  variant = 'solid',
  tint,
  className = '',
  style,
  testID,
  ...props
}: CardProps) {
  const { palette } = useAppTheme();

  const background = tint
    ? withAlpha(tint, '0F')
    : variant === 'muted'
      ? palette.surfaceMuted
      : variant === 'accent'
        ? withAlpha(palette.primary, '14')
        : palette.surface;

  const borderColor = tint
    ? withAlpha(tint, '59')
    : variant === 'accent'
      ? withAlpha(palette.primary, '33')
      : palette.border;

  const content = (
    <View
      className={`rounded-2xl border ${padded ? 'p-4' : ''} ${className}`}
      style={[{ backgroundColor: background, borderColor }, style]}
    >
      {children}
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        testID={testID}
        accessibilityRole="button"
        onPress={onPress}
        className="rounded-2xl active:opacity-80"
        {...props}
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View testID={testID} {...props}>
      {content}
    </View>
  );
}
