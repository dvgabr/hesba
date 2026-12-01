import type { ReactNode } from 'react';

import { Pressable, View, type ViewProps } from 'react-native';

import { useAppTheme } from '@/hooks/useAppTheme';

interface CardProps extends Omit<ViewProps, 'children' | 'onPress'> {
  children: ReactNode;
  onPress?: () => void;
}

export function Card({ children, onPress, style, testID, ...props }: CardProps) {
  const { palette } = useAppTheme();
  const content = (
    <View
      className="rounded-2xl border p-4"
      style={[{ backgroundColor: palette.surface, borderColor: palette.border }, style]}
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
        className="rounded-2xl active:opacity-70"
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
