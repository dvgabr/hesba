import { View } from 'react-native';

import { useAppTheme } from '@/hooks/useAppTheme';

interface ProgressBarProps {
  value: number;
  max?: number;
  color?: string;
  height?: number;
  className?: string;
  testID?: string;
}

/** Thin, rounded progress indicator used for lists and budgets. */
export function ProgressBar({
  value,
  max = 1,
  color,
  height = 6,
  className = '',
  testID,
}: ProgressBarProps) {
  const { palette } = useAppTheme();
  const ratio = max <= 0 ? 0 : Math.min(1, Math.max(0, value / max));

  return (
    <View
      testID={testID}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(ratio * 100) }}
      className={`w-full overflow-hidden rounded-full ${className}`}
      style={{ height, backgroundColor: palette.surfaceMuted }}
    >
      <View
        className="h-full rounded-full"
        style={{
          width: `${ratio * 100}%`,
          backgroundColor: color ?? palette.primary,
        }}
      />
    </View>
  );
}
