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
  ['Cherry', 'كرز', 'fruits', 'kg'],
  ['Coconut', 'جوز هند', 'fruits', 'piece'],
  ['Papaya', 'بابايا', 'fruits', 'piece'],
  ['Red Grapefruit', 'جريب فروت', 'fruits', 'piece'],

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
  ['Celery', 'كرفس', 'vegetables', 'bunch'],
  ['Radish', 'فجل', 'vegetables', 'bunch'],
  ['Sweet Potato', 'بطاطا', 'vegetables', 'kg'],
  ['Mushroom', 'مشروم', 'vegetables', 'pack'],
  ['Corn', 'ذرة', 'vegetables', 'piece'],
  ['Pumpkin', 'قرع عسل', 'vegetables', 'kg'],
  ['Leek', 'كرات', 'vegetables', 'bunch'],
  ['Artichoke', 'خرشوف', 'vegetables', 'piece'],
  ['Taro', 'قلقاس', 'vegetables', 'kg'],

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
  ['Ghee', 'سمنة', 'groceries', 'kg'],
  ['Butter', 'زبدة', 'groceries', 'pack'],
  ['Milk', 'لبن', 'groceries', 'L'],
  ['Powdered Milk', 'لبن بودرة', 'groceries', 'pack'],
  ['Yogurt', 'زبادي', 'groceries', 'piece'],
  ['Cheese', 'جبنة', 'groceries', 'kg'],
  ['Feta Cheese', 'جبنة فيتا', 'groceries', 'kg'],
  ['Mozzarella Cheese', 'جبنة موتزاريلا', 'groceries', 'pack'],
  ['Cheddar Cheese', 'جبنة شيدر', 'groceries', 'pack'],
  ['Cream Cheese', 'جبنة كريمي', 'groceries', 'box'],
  ['Eggs', 'بيض', 'groceries', 'dozen'],
  ['Bread', 'عيش', 'groceries', 'bag'],
  ['Toast Bread', 'توست', 'groceries', 'pack'],
  ['Pita Bread', 'عيش بلدي', 'groceries', 'bag'],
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
  ['Sardines', 'سردين', 'groceries', 'can'],
  ['Corn Canned', 'ذرة معلبة', 'groceries', 'can'],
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
  ['Gelatin', 'جيلاتين', 'groceries', 'pack'],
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

export const SEED_PRODUCT_COUNT = SEED_ROWS.length;
