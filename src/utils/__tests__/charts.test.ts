import { barHeights, donutSlices } from '@/utils/charts';

describe('chart geometry', () => {
  it('builds donut slices that fill the circle and skip zero values', () => {
    const slices = donutSlices(
      [
        { label: 'A', value: 50, color: '#f00' },
        { label: 'B', value: 0, color: '#0f0' },
        { label: 'C', value: 50, color: '#00f' },
      ],
      100,
      0,
    );
    expect(slices.map((slice) => slice.label)).toEqual(['A', 'C']);
    expect(slices[0]?.offset).toBe(0);
    expect(slices[1]?.offset).toBe(50);
    expect(slices.reduce((sum, slice) => sum + slice.length, 0)).toBeCloseTo(100);
  });

  it('scales bars against the largest value', () => {
    expect(barHeights([10, 20, 5], 100)).toEqual([50, 100, 25]);
    expect(barHeights([0, 0], 100)).toEqual([0, 0]);
  });
});
