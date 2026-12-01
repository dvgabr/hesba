export interface ChartSegment {
  label: string;
  value: number;
  color: string;
}

export interface DonutSlice extends ChartSegment {
  length: number;
  offset: number;
}

/**
 * Converts category totals into SVG dash lengths. Zero-value categories are
 * skipped so the donut never renders invisible or overlapping segments.
 */
export function donutSlices(
  segments: readonly ChartSegment[],
  circumference: number,
  gap = 3,
): DonutSlice[] {
  const positive = segments.filter((segment) => segment.value > 0);
  const total = positive.reduce((sum, segment) => sum + segment.value, 0);
  if (total <= 0 || circumference <= 0) return [];

  let offset = 0;
  return positive.map((segment) => {
    const raw = (segment.value / total) * circumference;
    const length = Math.max(1, raw - Math.min(gap, raw / 3));
    const slice = { ...segment, length, offset };
    offset += raw;
    return slice;
  });
}

export function barHeights(values: readonly number[], maxHeight: number): number[] {
  const max = Math.max(0, ...values);
  if (max <= 0) return values.map(() => 0);
  return values.map((value) => Math.max(value > 0 ? 3 : 0, (value / max) * maxHeight));
}
