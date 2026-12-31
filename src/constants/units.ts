import type { Language, QuantityUnit } from '@/types';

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
  bunch: 'bunch',
  jar: 'jar',
  can: 'can',
  bar: 'bar',
  other: 'other',
};

export const QUANTITY_UNIT_LABELS_AR: Record<QuantityUnit, string> = {
  kg: 'كيلو',
  g: 'جم',
  L: 'لتر',
  ml: 'مل',
  piece: 'قطعة',
  pack: 'باكت',
  bag: 'كيس',
  box: 'علبة',
  bottle: 'زجاجة',
  carton: 'كرتونة',
  dozen: 'دستة',
  bunch: 'حزمة',
  jar: 'برطمان',
  can: 'كان',
  bar: 'بار',
  other: 'أخرى',
};

export const WEIGHT_UNITS: ReadonlySet<QuantityUnit> = new Set(['kg', 'g']);
export const VOLUME_UNITS: ReadonlySet<QuantityUnit> = new Set(['L', 'ml']);

/** Unit labels follow the active UI language; custom units are always verbatim. */
export function unitLabel(unit: QuantityUnit, customUnit?: string, language: Language = 'en'): string {
  if (unit === 'other' && customUnit) return customUnit;
  return language === 'ar' ? QUANTITY_UNIT_LABELS_AR[unit] : QUANTITY_UNIT_LABELS[unit];
}
