import type { QuantityUnit } from '@/types';

export const QUANTITY_UNIT_LABELS: Record<QuantityUnit, string> = {
  kg: 'kg',
  g: 'g',
  L: 'L',
  ml: 'ml',
  piece: 'piece',
  pack: 'pack',
  bag: 'bag',
  box: 'box',
  bottle: 'bottle',
  carton: 'carton',
  dozen: 'dozen',
  other: 'other',
};

export const WEIGHT_UNITS: ReadonlySet<QuantityUnit> = new Set(['kg', 'g']);
export const VOLUME_UNITS: ReadonlySet<QuantityUnit> = new Set(['L', 'ml']);

export function unitLabel(unit: QuantityUnit, customUnit?: string): string {
  return unit === 'other' && customUnit ? customUnit : QUANTITY_UNIT_LABELS[unit];
}
