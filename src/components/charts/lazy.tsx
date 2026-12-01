import { lazy } from 'react';

import { View } from 'react-native';

import { useAppTheme } from '@/hooks/useAppTheme';

/**
 * Charts pull in `react-native-svg`, which is the heaviest module on the
 * dashboard screens. Loading them on demand keeps the first paint cheap.
 */
export const LineChart = lazy(() =>
  import('./LineChart').then((module) => ({ default: module.LineChart })),
);

export const BarChart = lazy(() =>
  import('./BarChart').then((module) => ({ default: module.BarChart })),
);

export const DonutChart = lazy(() =>
  import('./DonutChart').then((module) => ({ default: module.DonutChart })),
);

export const PriceLineChart = lazy(() =>
  import('./PriceLineChart').then((module) => ({ default: module.PriceLineChart })),
);

export function ChartFallback({ height = 140 }: { height?: number }) {
  const { palette } = useAppTheme();
  return (
    <View
      testID="chart-loading"
      className="my-2 rounded-xl"
      style={{ height, backgroundColor: palette.border, opacity: 0.5 }}
    />
  );
}
