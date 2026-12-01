import type { Category } from '@/types';

/** Defaults seeded into the local database on first run. */
export interface DefaultCategory {
  id: string;
  name: string;
  icon: string;
  color: string;
}

export const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
  { id: 'groceries', name: 'Supermarket / Groceries', icon: 'basket', color: '#2C8A6B' },
  { id: 'vegetables', name: 'Vegetables', icon: 'carrot', color: '#4CAF50' },
  { id: 'fruits', name: 'Fruits', icon: 'apple', color: '#E53935' },
  { id: 'meat', name: 'Meat & Poultry', icon: 'beef', color: '#AD3B36' },
  { id: 'dairy', name: 'Dairy & Eggs', icon: 'milk', color: '#F9A825' },
  { id: 'bakery', name: 'Bakery', icon: 'croissant', color: '#D98E04' },
  { id: 'pharmacy', name: 'Pharmacy', icon: 'pill', color: '#7E57C2' },
  { id: 'household', name: 'Household Supplies', icon: 'home', color: '#26A69A' },
  { id: 'bills', name: 'Bills & Utilities', icon: 'receipt', color: '#455A64' },
  { id: 'fuel', name: 'Fuel', icon: 'fuel', color: '#5D4037' },
  { id: 'restaurants', name: 'Restaurants & Food', icon: 'utensils', color: '#EF6C00' },
  { id: 'clothing', name: 'Clothing', icon: 'shirt', color: '#3949AB' },
  { id: 'personal-care', name: 'Personal Care', icon: 'sparkles', color: '#EC407A' },
  { id: 'other', name: 'Other', icon: 'dots-horizontal', color: '#78909C' },
];

/** Icon keys shown in the category editor and used by every category glyph. */
export const CATEGORY_ICON_OPTIONS = [
  { icon: 'basket', label: 'Basket' },
  { icon: 'cart', label: 'Cart' },
  { icon: 'carrot', label: 'Carrot' },
  { icon: 'apple', label: 'Apple' },
  { icon: 'beef', label: 'Meat' },
  { icon: 'milk', label: 'Milk' },
  { icon: 'croissant', label: 'Bakery' },
  { icon: 'pill', label: 'Pharmacy' },
  { icon: 'home', label: 'Home' },
  { icon: 'receipt', label: 'Receipt' },
  { icon: 'fuel', label: 'Fuel' },
  { icon: 'utensils', label: 'Food' },
  { icon: 'shirt', label: 'Clothing' },
  { icon: 'sparkles', label: 'Care' },
  { icon: 'coffee', label: 'Coffee' },
  { icon: 'gift', label: 'Gift' },
  { icon: 'book', label: 'Books' },
  { icon: 'paw', label: 'Pets' },
  { icon: 'dots-horizontal', label: 'Other' },
] as const;

export const CATEGORY_COLOR_OPTIONS = [
  '#2C8A6B',
  '#4CAF50',
  '#E53935',
  '#AD3B36',
  '#F9A825',
  '#D98E04',
  '#7E57C2',
  '#26A69A',
  '#455A64',
  '#5D4037',
  '#EF6C00',
  '#3949AB',
  '#EC407A',
  '#78909C',
] as const;

export function toCategory(category: DefaultCategory, householdId: string, now: number): Category {
  return {
    id: category.id,
    householdId,
    name: category.name,
    icon: category.icon,
    color: category.color,
    isActive: true,
    isDefault: true,
    createdAt: now,
    updatedAt: now,
  };
}
