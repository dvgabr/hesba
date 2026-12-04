import { memo } from 'react';

import { useWindowDimensions, View } from 'react-native';

import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { AppText } from '@/components/common/AppText';
import { useAppTheme } from '@/hooks/useAppTheme';
import { priceChartPoints } from '@/utils/prices';

interface LineChartProps {
  values: readonly number[];
  labels?: readonly string[];
  height?: number;
  color?: string;
  testID?: string;
}

/** Explicit pixel dimensions keep react-native-svg reliable on native and web. */
function LineChartComponent({ values, labels, height = 140, color, testID }: LineChartProps) {
  const { palette } = useAppTheme();
  const { width: windowWidth } = useWindowDimensions();
  const width = Math.max(180, Math.min(420, windowWidth - 72));
  const points = priceChartPoints(values, width, height, 18);
  const stroke = color ?? palette.primary;

  if (points.length === 0) return null;

  return (
    <View testID={testID} className="my-2">
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {[0.25, 0.5, 0.75].map((ratio) => (
          <Line
            key={ratio}
            x1={0}
            x2={width}
            y1={height * ratio}
            y2={height * ratio}
            stroke={palette.border}
            strokeWidth={1}
          />
        ))}
        <Polyline
          points={points.map((point) => `${point.x},${point.y}`).join(' ')}
          fill="none"
          stroke={stroke}
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {points.map((point, index) => (
          <Circle
            key={`${point.x}-${index}`}
            cx={point.x}
            cy={point.y}
            r={4}
            fill={palette.surface}
            stroke={stroke}
            strokeWidth={2}
          />
        ))}
      </Svg>
      {labels && labels.length === points.length ? (
        // The SVG is drawn left-to-right, so keep its labels in the same
        // physical order even when the surrounding screen is RTL.
        <View className="mt-1 flex-row justify-between" style={{ direction: 'ltr' }}>
          {labels.map((label, index) => (
            <AppText key={`${label}-${index}`} variant="caption" muted className="text-[10px]">
              {label}
            </AppText>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Charts only re-render when their aggregated values change. */
export const LineChart = memo(LineChartComponent);
