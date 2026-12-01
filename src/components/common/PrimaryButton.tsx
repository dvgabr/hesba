import { Pressable, type PressableProps } from 'react-native';

import { AppText } from './AppText';
import { useAppTheme } from '@/hooks/useAppTheme';

interface PrimaryButtonProps extends Omit<PressableProps, 'children' | 'onPress'> {
  label: string;
  onPress: () => void;
  loading?: boolean;
  variant?: 'primary' | 'secondary';
}

export function PrimaryButton({
  label,
  onPress,
  loading = false,
  variant = 'primary',
  disabled,
  testID,
  ...props
}: PrimaryButtonProps) {
  const { palette } = useAppTheme();
  const isPrimary = variant === 'primary';
  const inactive = disabled === true || loading;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={inactive}
      onPress={onPress}
      className="min-h-12 items-center justify-center rounded-xl border px-5 py-3 active:opacity-80"
      style={{
        backgroundColor: inactive
          ? palette.surfaceMuted
          : isPrimary
            ? palette.primary
            : palette.surface,
        borderColor: isPrimary && !inactive ? palette.primary : palette.border,
      }}
      {...props}
    >
      <AppText
        variant="caption"
        className="font-semibold"
        style={{ color: inactive ? palette.textMuted : isPrimary ? palette.onPrimary : palette.text }}
      >
        {loading ? `${label}…` : label}
      </AppText>
    </Pressable>
  );
}
