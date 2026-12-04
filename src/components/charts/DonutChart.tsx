import { memo } from 'react';

import { View } from 'react-native';

import Svg, { Circle } from 'react-native-svg';

import { AppText } from '@/components/common/AppText';
import { useAppTheme } from '@/hooks/useAppTheme';
import { donutSlices, type ChartSegment } from '@/utils/charts';

interface DonutChartProps {
  segments: readonly ChartSegment[];
  centerLabel: string;
  centerValue: string;
  size?: number;
  testID?: string;
}

function DonutChartComponent({ segments, centerLabel, centerValue, size = 160, testID }: DonutChartProps) {
  const { palette } = useAppTheme();
  const strokeWidth = 22;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const slices = donutSlices(segments, circumference);

  return (
    <View testID={testID} className="my-2 items-center">
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={palette.border}
            strokeWidth={strokeWidth}
          />
          {slices.map((slice) => (
            <Circle
              key={slice.label}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={slice.color}
              strokeWidth={strokeWidth}
              strokeDasharray={`${slice.length} ${circumference - slice.length}`}
              strokeDashoffset={-slice.offset}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          ))}
        </Svg>
        <View className="absolute inset-0 items-center justify-center">
          <AppText variant="caption" muted>
            {centerLabel}
          </AppText>
          <AppText variant="heading">{centerValue}</AppText>
        </View>
      </View>
    </View>
  );
}

export const DonutChart = memo(DonutChartComponent);
