import type { Product, QuantityUnit } from '@/types';
import { normalizeText } from '@/utils/search';

/**
 * Pre-defined household catalog. These products are seeded once on first run
 * (and backfilled for existing installs) so the catalog is useful immediately.
 * Names are stored in both languages and both are searchable.
 */
type SeedRow = readonly [nameEn: string, nameAr: string, categoryId: string, unit: QuantityUnit];

const SEED_ROWS: readonly SeedRow[] = [
  // Fruits
  ['Apple', 'تفاح', 'fruits', 'kg'],
  ['Banana', 'موز', 'fruits', 'kg'],
  ['Orange', 'برتقال', 'fruits', 'kg'],
  ['Mandarin', 'يوسفي', 'fruits', 'kg'],
  ['Mango', 'مانجو', 'fruits', 'kg'],
  ['Strawberry', 'فراولة', 'fruits', 'box'],
  ['Grapes', 'عنب', 'fruits', 'kg'],
  ['Watermelon', 'بطيخ', 'fruits', 'piece'],
  ['Cantaloupe', 'كانتالوب', 'fruits', 'piece'],
  ['Guava', 'جوافة', 'fruits', 'kg'],
  ['Peach', 'خوخ', 'fruits', 'kg'],
  ['Plum', 'برقوق', 'fruits', 'kg'],
  ['Pear', 'كمثرى', 'fruits', 'kg'],
  ['Pomegranate', 'رمان', 'fruits', 'kg'],
  ['Pineapple', 'أناناس', 'fruits', 'piece'],
  ['Kiwi', 'كيوي', 'fruits', 'kg'],
  ['Lemon', 'ليمون', 'fruits', 'kg'],
  ['Fig', 'تين', 'fruits', 'kg'],
  ['Dates', 'بلح', 'fruits', 'kg'],
  ['Avocado', 'أفوكادو', 'fruits', 'piece'],
  ['Apricot', 'مشمش', 'fruits', 'kg'],

  // Vegetables
  ['Tomato', 'طماطم', 'vegetables', 'kg'],
  ['Potato', 'بطاطس', 'vegetables', 'kg'],
  ['Onion', 'بصل', 'vegetables', 'kg'],
  ['Garlic', 'ثوم', 'vegetables', 'kg'],
  ['Cucumber', 'خيار', 'vegetables', 'kg'],
  ['Carrot', 'جزر', 'vegetables', 'kg'],
  ['Bell Pepper', 'فلفل رومي', 'vegetables', 'kg'],
  ['Green Pepper', 'فلفل أخضر', 'vegetables', 'kg'],
  ['Hot Pepper', 'فلفل حار', 'vegetables', 'kg'],
  ['Eggplant', 'باذنجان', 'vegetables', 'kg'],
  ['Zucchini', 'كوسة', 'vegetables', 'kg'],
  ['Broccoli', 'بروكلي', 'vegetables', 'piece'],
  ['Cauliflower', 'قرنبيط', 'vegetables', 'piece'],
  ['Cabbage', 'كرنب', 'vegetables', 'piece'],
  ['Lettuce', 'خس', 'vegetables', 'piece'],
  ['Spinach', 'سبانخ', 'vegetables', 'bunch'],
  ['Molokhia', 'ملوخية', 'vegetables', 'bunch'],
  ['Green Beans', 'فاصوليا خضراء', 'vegetables', 'kg'],
  ['Peas', 'بسلة', 'vegetables', 'kg'],
  ['Okra', 'بامية', 'vegetables', 'kg'],
  ['Green Onion', 'بصل أخضر', 'vegetables', 'bunch'],
  ['Parsley', 'بقدونس', 'vegetables', 'bunch'],
  ['Coriander', 'كزبرة', 'vegetables', 'bunch'],
  ['Dill', 'شبت', 'vegetables', 'bunch'],
  ['Mint', 'نعناع', 'vegetables', 'bunch'],
  ['Arugula', 'جرجير', 'vegetables', 'bunch'],
  ['Radish', 'فجل', 'vegetables', 'bunch'],
  ['Sweet Potato', 'بطاطا', 'vegetables', 'kg'],
  ['Corn', 'ذرة', 'vegetables', 'piece'],
  ['Leek', 'كرات', 'vegetables', 'bunch'],

  // Groceries
  ['Rice', 'أرز', 'groceries', 'kg'],
  ['White Sugar', 'سكر أبيض', 'groceries', 'kg'],
  ['Brown Sugar', 'سكر بني', 'groceries', 'kg'],
  ['Flour', 'دقيق', 'groceries', 'kg'],
  ['Corn Flour', 'نشا ذرة', 'groceries', 'pack'],
  ['Pasta', 'مكرونة', 'groceries', 'pack'],
  ['Vermicelli', 'شعرية', 'groceries', 'pack'],
  ['Lentils', 'عدس', 'groceries', 'kg'],
  ['Fava Beans', 'فول', 'groceries', 'kg'],
  ['Chickpeas', 'حمص', 'groceries', 'kg'],
  ['White Beans', 'فاصوليا بيضاء', 'groceries', 'kg'],
  ['Black Pepper', 'فلفل أسود', 'groceries', 'pack'],
  ['Salt', 'ملح', 'groceries', 'pack'],
  ['Cumin', 'كمون', 'groceries', 'pack'],
  ['Coriander Powder', 'كزبرة ناشفة', 'groceries', 'pack'],
  ['Paprika', 'بابريكا', 'groceries', 'pack'],
  ['Turmeric', 'كركم', 'groceries', 'pack'],
  ['Cinnamon', 'قرفة', 'groceries', 'pack'],
  ['Bay Leaves', 'ورق لورا', 'groceries', 'pack'],
  ['Tea', 'شاي', 'groceries', 'box'],
  ['Coffee', 'قهوة', 'groceries', 'pack'],
  ['Instant Coffee', 'نسكافيه', 'groceries', 'jar'],
  ['Cocoa Powder', 'كاكاو', 'groceries', 'pack'],
  ['Cooking Oil', 'زيت طعام', 'groceries', 'L'],
  ['Olive Oil', 'زيت زيتون', 'groceries', 'L'],
  ['Vinegar', 'خل', 'groceries', 'L'],
  ['Ghee', 'سمنة', 'dairy', 'kg'],
  ['Butter', 'زبدة', 'dairy', 'pack'],
  ['Milk', 'لبن', 'dairy', 'L'],
  ['Powdered Milk', 'لبن بودرة', 'dairy', 'pack'],
  ['Yogurt', 'زبادي', 'dairy', 'piece'],
  ['Cheese', 'جبنة', 'dairy', 'kg'],
  ['Feta Cheese', 'جبنة فيتا', 'dairy', 'kg'],
  ['Mozzarella Cheese', 'جبنة موتزاريلا', 'dairy', 'pack'],
  ['Eggs', 'بيض', 'dairy', 'dozen'],
  ['Bread', 'عيش', 'bakery', 'bag'],
  ['Toast Bread', 'توست', 'bakery', 'pack'],
  ['Pita Bread', 'عيش بلدي', 'bakery', 'bag'],
  ['Cornflakes', 'كورن فليكس', 'groceries', 'box'],
  ['Oats', 'شوفان', 'groceries', 'pack'],
  ['Honey', 'عسل', 'groceries', 'jar'],
  ['Jam', 'مربى', 'groceries', 'jar'],
  ['Peanut Butter', 'زبدة فول سوداني', 'groceries', 'jar'],
  ['Tomato Paste', 'صلصة طماطم', 'groceries', 'can'],
  ['Ketchup', 'كاتشب', 'groceries', 'bottle'],
  ['Mayonnaise', 'مايونيز', 'groceries', 'jar'],
  ['Mustard', 'مستردة', 'groceries', 'jar'],
  ['Soy Sauce', 'صويا صوص', 'groceries', 'bottle'],
  ['Hot Sauce', 'شطة', 'groceries', 'bottle'],
  ['Tuna', 'تونة', 'groceries', 'can'],
  ['Pickles', 'مخلل', 'groceries', 'jar'],
  ['Olives', 'زيتون', 'groceries', 'jar'],
  ['Chips', 'شيبسي', 'groceries', 'bag'],
  ['Biscuits', 'بسكويت', 'groceries', 'pack'],
  ['Chocolate', 'شوكولاتة', 'groceries', 'bar'],
  ['Instant Noodles', 'اندومي', 'groceries', 'pack'],
  ['Popcorn', 'فشار', 'groceries', 'pack'],
  ['Nuts', 'مكسرات', 'groceries', 'kg'],
  ['Raisins', 'زبيب', 'groceries', 'kg'],
  ['Dried Dates', 'تمر', 'groceries', 'kg'],
  ['Coconut Flakes', 'جوز هند مبشور', 'groceries', 'pack'],
  ['Baking Powder', 'بيكنج بودر', 'groceries', 'pack'],
  ['Vanilla', 'فانيليا', 'groceries', 'pack'],
  ['Yeast', 'خميرة', 'groceries', 'pack'],
];

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function seedProductId(nameEn: string): string {
  return `seed-${slug(nameEn)}`;
}

export function seedProducts(householdId: string, createdBy: string, now: number): Product[] {
  return SEED_ROWS.map(([nameEn, nameAr, categoryId, unit]) => ({
    id: seedProductId(nameEn),
    householdId,
    name: nameEn,
    nameEn,
    nameAr,
    normalizedNames: [...new Set([normalizeText(nameEn), normalizeText(nameAr)])],
    categoryId,
    defaultUnit: unit,
    createdBy,
    createdAt: now,
    updatedAt: now,
    isActive: true,
    purchaseCount: 0,
  }));
}

/** Adds any missing seeded products without touching user-created or edited ones. */
export function mergeSeedProducts(existing: readonly Product[], now: number, householdId: string, createdBy: string): Product[] {
  const knownIds = new Set(existing.map((product) => product.id));
  const knownNames = new Set(existing.flatMap((product) => product.normalizedNames));
  const missing = seedProducts(householdId, createdBy, now).filter((product) =>
    !knownIds.has(product.id) && !product.normalizedNames.some((name) => knownNames.has(name)),
  );
  return missing.length > 0 ? [...existing, ...missing] : [...existing];
}

/**
 * Moves previously seeded products whose category was the old generic
 * "groceries" default into the more specific category the catalog now uses.
 * User-created products and products the user moved elsewhere are untouched.
 */
export function refreshSeedProductCategories(
  existing: readonly Product[],
  now: number,
): Product[] {
  const seedById = new Map(
    SEED_ROWS.map(([nameEn, , categoryId]) => [seedProductId(nameEn), categoryId]),
  );
  let changed = false;
  const next = existing.map((product) => {
    const categoryId = seedById.get(product.id);
    if (!categoryId || categoryId === 'groceries' || product.categoryId !== 'groceries') {
      return product;
    }
    changed = true;
    return { ...product, categoryId, updatedAt: now };
  });
  return changed ? next : [...existing];
}

export const SEED_PRODUCT_COUNT = SEED_ROWS.length;
