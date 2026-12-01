import { LineChart } from './LineChart';

interface PriceLineChartProps {
  values: readonly number[];
  color?: string;
  testID?: string;
}

/** Price history uses the same measured chart as the expense dashboard. */
export function PriceLineChart({ values, color, testID }: PriceLineChartProps) {
  return <LineChart values={values} color={color} testID={testID} />;
}
