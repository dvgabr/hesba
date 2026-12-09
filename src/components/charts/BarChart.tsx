import { memo } from 'react';

import { View } from 'react-native';

import { AppText } from '@/components/common/AppText';
import { useAppTheme } from '@/hooks/useAppTheme';
import { barHeights } from '@/utils/charts';

interface BarChartProps {
  values: readonly number[];
  labels: readonly string[];
  color?: string;
  height?: number;
  testID?: string;
}

/** Lightweight bars rendered with native views; no canvas or native module needed. */
function BarChartComponent({ values, labels, color, height = 120, testID }: BarChartProps) {
  const { palette } = useAppTheme();
  const bars = barHeights(values, height);
  const barColor = color ?? palette.primary;
  const description = labels.map((label, index) => `${label} ${values[index] ?? 0}`).join(', ');

  return (
    <View
      testID={testID}
      className="my-2"
      accessible
      accessibilityRole="image"
      accessibilityLabel={description}
    >
      <View className="flex-row items-end gap-2" style={{ height }}>
        {bars.map((barHeight, index) => (
          <View key={`${labels[index] ?? index}-${index}`} className="flex-1 items-center justify-end">
            <View
              className="w-full rounded-t-lg"
              style={{ height: barHeight, backgroundColor: barHeight > 0 ? barColor : palette.border }}
            />
          </View>
        ))}
      </View>
      <View className="mt-2 flex-row gap-2">
        {labels.map((label, index) => (
          <View key={`${label}-${index}`} className="flex-1">
            <AppText variant="caption" muted className="text-center text-[10px]" numberOfLines={1}>
              {label}
            </AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

export const BarChart = memo(BarChartComponent);
