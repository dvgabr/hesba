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
  className?: string;
}

export function Card({
  children,
  onPress,
  padded = true,
  variant = 'solid',
  className = '',
  style,
  testID,
  ...props
}: CardProps) {
  const { palette } = useAppTheme();
  const background =
    variant === 'muted'
      ? palette.surfaceMuted
      : variant === 'accent'
        ? `${palette.primary}14`
        : palette.surface;

  const content = (
    <View
      className={`rounded-2xl border ${padded ? 'p-4' : ''} ${className}`}
      style={[
        {
          backgroundColor: background,
          borderColor: variant === 'accent' ? `${palette.primary}33` : palette.border,
        },
        style,
      ]}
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
