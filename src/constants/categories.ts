import type { Category } from '@/types';

/** Defaults seeded into the local database on first run. */
export interface DefaultCategory {
  id: string;
  name: string;
  nameAr: string;
  icon: string;
  color: string;
}

export const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
  { id: 'groceries', name: 'Supermarket', nameAr: 'سوبر ماركت', icon: 'basket', color: '#2C8A6B' },
  { id: 'vegetables', name: 'Vegetables', nameAr: 'خضروات', icon: 'carrot', color: '#4CAF50' },
  { id: 'fruits', name: 'Fruits', nameAr: 'فواكه', icon: 'apple', color: '#E53935' },
  { id: 'meat', name: 'Meat & Poultry', nameAr: 'لحوم ودواجن', icon: 'beef', color: '#AD3B36' },
  { id: 'dairy', name: 'Dairy & Eggs', nameAr: 'ألبان وبيض', icon: 'milk', color: '#F9A825' },
  { id: 'bakery', name: 'Bakery', nameAr: 'مخبوزات', icon: 'croissant', color: '#D98E04' },
  { id: 'pharmacy', name: 'Pharmacy', nameAr: 'صيدلية', icon: 'pill', color: '#7E57C2' },
  { id: 'household', name: 'Household Supplies', nameAr: 'مستلزمات المنزل', icon: 'home', color: '#26A69A' },
  { id: 'bills', name: 'Bills & Utilities', nameAr: 'فواتير ومرافق', icon: 'receipt', color: '#455A64' },
  { id: 'fuel', name: 'Fuel', nameAr: 'بنزين', icon: 'fuel', color: '#5D4037' },
  { id: 'restaurants', name: 'Restaurants & Food', nameAr: 'مطاعم وأكل', icon: 'utensils', color: '#EF6C00' },
  { id: 'clothing', name: 'Clothing', nameAr: 'ملابس', icon: 'shirt', color: '#3949AB' },
  { id: 'personal-care', name: 'Personal Care', nameAr: 'عناية شخصية', icon: 'sparkles', color: '#EC407A' },
  { id: 'other', name: 'Other', nameAr: 'أخرى', icon: 'dots-horizontal', color: '#78909C' },
  { id: 'vehicles', name: 'Vehicles', nameAr:'مركبات', icon: 'car', color: '#D22935' },
];

/**
 * Words and phrases users type for the built-in categories. Quick add matches
 * these against an explicit category mention ("... من الخضار", "المنظفات: ...")
 * without changing the category's display name.
 */
export interface CategoryAlias {
  id: string;
  names: readonly string[];
}

export const DEFAULT_CATEGORY_ALIASES: readonly CategoryAlias[] = [
  {
    id: 'groceries',
    names: [
      'supermarket',
      'super market',
      'groceries',
      'grocery',
      'سوبر ماركت',
      'سوبرماركت',
      'بقالة',
      'بقاله',
      'سوبر',
    ],
  },
  {
    id: 'vegetables',
    names: ['vegetables', 'vegetable', 'veg', 'خضار', 'خضروات'],
  },
  {
    id: 'fruits',
    names: ['fruits', 'fruit', 'فواكه', 'فاكهة', 'فاكهه'],
  },
  {
    id: 'meat',
    names: ['meat', 'meats', 'poultry', 'لحوم', 'لحم', 'دواجن', 'لحوم ودواجن'],
  },
  {
    id: 'dairy',
    names: ['dairy', 'dairy and eggs', 'ألبان', 'البان', 'ألبان وبيض', 'منتجات الألبان'],
  },
  {
    id: 'bakery',
    names: ['bakery', 'مخبوزات', 'خبز ومخبوزات'],
  },
  {
    id: 'pharmacy',
    names: ['pharmacy', 'صيدلية', 'أدوية', 'ادويه'],
  },
  {
    id: 'household',
    names: [
      'household',
      'household supplies',
      'cleaning',
      'cleaning supplies',
      'منظفات',
      'منظفات المنزل',
      'مستلزمات المنزل',
      'أدوات منزلية',
      'ادوات منزليه',
    ],
  },
  {
    id: 'bills',
    names: ['bills', 'utilities', 'bills and utilities', 'فواتير', 'فواتير ومرافق', 'مرافق'],
  },
  {
    id: 'fuel',
    names: ['fuel', 'petrol', 'بنزين', 'وقود'],
  },
  {
    id: 'restaurants',
    names: ['restaurants', 'restaurant', 'food', 'مطاعم', 'مطعم', 'أكل', 'اكل'],
  },
  {
    id: 'clothing',
    names: ['clothing', 'clothes', 'ملابس'],
  },
  {
    id: 'personal-care',
    names: ['personal care', 'عناية شخصية', 'عنايه شخصيه'],
  },
  {
    id: 'other',
    names: ['other', 'misc', 'أخرى', 'اخرى', 'متنوع', 'متنوعة'],
  },
  {
    id: 'vehicles',
    names: ['vehicles', 'vehicle', 'cars', 'مركبات', 'سيارات'],
  },
];

/** Icon keys shown in the category editor and used by every category glyph. */
export const CATEGORY_ICON_OPTIONS = [
  // Groceries & food
  { icon: 'basket', label: 'Basket' },
  { icon: 'cart', label: 'Cart' },
  { icon: 'storefront', label: 'Store' },
  { icon: 'carrot', label: 'Veggies' },
  { icon: 'apple', label: 'Fruits' },
  { icon: 'watermelon', label: 'Melon' },
  { icon: 'beef', label: 'Meat' },
  { icon: 'milk', label: 'Dairy' },
  { icon: 'egg', label: 'Eggs' },
  { icon: 'cheese', label: 'Cheese' },
  { icon: 'croissant', label: 'Bakery' },
  { icon: 'fish', label: 'Fish' },
  { icon: 'candy', label: 'Candy' },
  { icon: 'cake', label: 'Cake' },
  { icon: 'coffee', label: 'Coffee' },
  { icon: 'utensils', label: 'Food' },
  // Home & kitchen
  { icon: 'home', label: 'Home' },
  { icon: 'sofa', label: 'Sofa' },
  { icon: 'bed', label: 'Bed' },
  { icon: 'lamp', label: 'Light' },
  { icon: 'fridge', label: 'Fridge' },
  { icon: 'microwave', label: 'Kitchen' },
  { icon: 'washing-machine', label: 'Laundry' },
  { icon: 'broom', label: 'Cleaning' },
  { icon: 'spray-bottle', label: 'Spray' },
  { icon: 'trash', label: 'Waste' },
  { icon: 'recycle', label: 'Recycle' },
  { icon: 'tools', label: 'Tools' },
  { icon: 'package', label: 'Package' },
  { icon: 'fan', label: 'Fan' },
  // Health & personal care
  { icon: 'pill', label: 'Pharmacy' },
  { icon: 'medical-bag', label: 'Medical' },
  { icon: 'bandage', label: 'First aid' },
  { icon: 'toothbrush', label: 'Dental' },
  { icon: 'hand-wash', label: 'Hygiene' },
  { icon: 'sparkles', label: 'Care' },
  { icon: 'shirt', label: 'Clothing' },
  { icon: 'shoe', label: 'Shoes' },
  { icon: 'dumbbell', label: 'Sports' },
  { icon: 'heart', label: 'Health' },
  // Bills & money
  { icon: 'receipt', label: 'Bills' },
  { icon: 'cash', label: 'Cash' },
  { icon: 'credit-card', label: 'Cards' },
  { icon: 'wallet', label: 'Wallet' },
  { icon: 'piggy-bank', label: 'Savings' },
  { icon: 'chart-line', label: 'Invest' },
  { icon: 'briefcase', label: 'Work' },
  // Family & leisure
  { icon: 'baby-bottle', label: 'Baby' },
  { icon: 'paw', label: 'Pets' },
  { icon: 'gift', label: 'Gifts' },
  { icon: 'book', label: 'Books' },
  { icon: 'school', label: 'School' },
  { icon: 'laptop', label: 'Laptop' },
  { icon: 'cellphone', label: 'Phone' },
  { icon: 'gamepad', label: 'Gaming' },
  { icon: 'music', label: 'Music' },
  { icon: 'movie', label: 'Movies' },
  // Garden, transport & other
  { icon: 'flower', label: 'Plants' },
  { icon: 'tree', label: 'Garden' },
  { icon: 'leaf', label: 'Nature' },
  { icon: 'car', label: 'Car' },
  { icon: 'motorbike', label: 'Moto' },
  { icon: 'bike', label: 'Bicycle' },
  { icon: 'bus', label: 'Bus' },
  { icon: 'airplane', label: 'Travel' },
  { icon: 'fuel', label: 'Fuel' },
  { icon: 'umbrella', label: 'Umbrella' },
  { icon: 'wifi', label: 'Internet' },
  { icon: 'star', label: 'Favorites' },
  { icon: 'dots-horizontal', label: 'Other' },
] as const;

export const CATEGORY_COLOR_OPTIONS = [
  '#2C8A6B',
  '#1E88E5',
  '#3949AB',
  '#5E35B1',
  '#8E24AA',
  '#7E57C2',
  '#D81B60',
  '#EC407A',
  '#E53935',
  '#D22935',
  '#AD3B36',
  '#F4511E',
  '#EF6C00',
  '#FB8C00',
  '#F9A825',
  '#D98E04',
  '#FDD835',
  '#C0CA33',
  '#7CB342',
  '#4CAF50',
  '#26A69A',
  '#00897B',
  '#00ACC1',
  '#546E7A',
  '#78909C',
  '#455A64',
  '#5D4037',
  '#6D4C41',
  '#8D6E63',
] as const;

export function toCategory(category: DefaultCategory, householdId: string, now: number): Category {
  return {
    id: category.id,
    householdId,
    name: category.name,
    nameAr: category.nameAr,
    icon: category.icon,
    color: category.color,
    isActive: true,
    isDefault: true,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Adds default categories that are missing from a stored list and fills in
 * Arabic names on old default rows, without rewriting a user's own edits or
 * touching custom categories.
 */
export function mergeDefaultCategories(
  existing: readonly Category[],
  householdId: string,
  now: number,
): Category[] {
  const defaultsById = new Map(DEFAULT_CATEGORIES.map((category) => [category.id, category]));
  const seen = new Set<string>();
  const merged = existing.map((category) => {
    seen.add(category.id);
    const defaults = defaultsById.get(category.id);
    if (!defaults || category.nameAr) return category;
    return { ...category, nameAr: defaults.nameAr };
  });
  for (const category of DEFAULT_CATEGORIES) {
    if (seen.has(category.id)) continue;
    merged.push(toCategory(category, householdId, now));
  }
  return merged;
}
