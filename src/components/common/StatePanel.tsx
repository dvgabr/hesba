import { Pressable, View, type ViewProps } from 'react-native';

import { AppText } from './AppText';
import { useAppTheme } from '@/hooks/useAppTheme';

type StateKind = 'neutral' | 'empty' | 'loading' | 'error';

interface StatePanelProps extends Omit<ViewProps, 'children'> {
  title: string;
  message?: string;
  kind?: StateKind;
  actionLabel?: string;
  onAction?: () => void;
}

export function StatePanel({
  title,
  message,
  kind = 'neutral',
  actionLabel,
  onAction,
  style,
  ...props
}: StatePanelProps) {
  const { palette } = useAppTheme();
  const isError = kind === 'error';

  return (
    <View
      {...props}
      className="rounded-2xl border p-5"
      style={[
        {
          backgroundColor: isError ? palette.surfaceMuted : palette.surface,
          borderColor: isError ? palette.danger : palette.border,
        },
        style,
      ]}
    >
      <AppText variant="heading">{title}</AppText>
      {message ? (
        <AppText variant="caption" muted className="mt-2">
          {message}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <Pressable className="mt-4 self-start" onPress={onAction} accessibilityRole="button">
          <AppText variant="caption" className="font-semibold" style={{ color: palette.primary }}>
            {actionLabel}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}
