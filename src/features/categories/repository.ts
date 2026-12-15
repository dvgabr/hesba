import type { Category, Language } from '@/types';
import { DEFAULT_CATEGORIES, toCategory } from '@/constants/categories';
import { AppError } from '@/services/errors';
import {
  LOCAL_HOUSEHOLD_ID,
  logActivity,
  mutateLocalData,
  watchLocalRows,
  type LocalData,
} from '@/services/local/db';
import { createId } from '@/utils/id';
import { categoryFormSchema, firstValidationMessage } from '@/utils/validation';
import { compareText } from '@/utils/search';

export interface CategoryInput {
  name: string;
  nameEn?: string;
  nameAr?: string;
  icon: string;
  color: string;
}

export function watchCategories(
  _householdId: string,
  listener: (categories: Category[]) => void,
  onError?: (error: unknown) => void,
): () => void {
  return watchLocalRows(
    (data) => data.categories,
    (categories) => listener([...categories].sort((a, b) => compareText(a.name, b.name))),
    onError,
  );
}

/** Local storage is seeded with defaults; this keeps older installs safe. */
export function visibleCategories(categories: readonly Category[], householdId: string): Category[] {
  const now = Date.now();
  const source = categories.length > 0
    ? categories.filter((category) => category.isActive)
    : DEFAULT_CATEGORIES.map((category) => toCategory(category, householdId || LOCAL_HOUSEHOLD_ID, now));
  return [...source].sort((a, b) => compareText(a.name, b.name));
}

/** Cached variant used by category consumers via `useLocalQuery`. */
export function selectVisibleCategories(data: LocalData): Category[] {
  return visibleCategories(data.categories, LOCAL_HOUSEHOLD_ID);
}

/**
 * Picks the name for the active display language. Every category has a primary
 * `name`, which is also the fallback when the matching translation is missing.
 */
export function categoryName(category: Category, language: Language = 'en'): string {
  if (language === 'ar') return category.nameAr || category.name || category.nameEn || '';
  return category.nameEn || category.name || category.nameAr || '';
}

function parseInput(values: CategoryInput) {
  const parsed = categoryFormSchema.safeParse(values);
  if (!parsed.success) {
    throw new AppError('category/invalid', firstValidationMessage(parsed.error));
  }
  return parsed.data;
}

function assertUniqueName(
  categories: readonly Category[],
  names: readonly (string | undefined)[],
  ignoreId?: string,
): void {
  const wanted = new Set(
    names
      .map((name) => name?.trim().toLocaleLowerCase())
      .filter((name): name is string => Boolean(name)),
  );
  const duplicate = categories.some(
    (category) =>
      category.isActive &&
      category.id !== ignoreId &&
      [category.name, category.nameEn, category.nameAr].some((name) => {
        const normalized = name?.trim().toLocaleLowerCase();
        return normalized ? wanted.has(normalized) : false;
      }),
  );
  if (duplicate) {
    throw new AppError('category/duplicate', 'A category with this name already exists.');
  }
}

export async function createCategory(values: CategoryInput): Promise<Category> {
  const input = parseInput(values);
  const now = Date.now();
  const category: Category = {
    id: createId(),
    householdId: LOCAL_HOUSEHOLD_ID,
    name: input.name,
    nameEn: input.nameEn,
    nameAr: input.nameAr,
    icon: input.icon,
    color: input.color,
    isActive: true,
    isDefault: false,
    createdAt: now,
    updatedAt: now,
  };

  await mutateLocalData((data) => {
    assertUniqueName(data.categories, [input.name, input.nameEn, input.nameAr]);
    data.categories.push(category);
    logActivity(data, 'category_created', 'category', category.id, { name: category.name });
  }, ['categories', 'activityLogs']);
  return category;
}

export async function updateCategory(id: string, values: CategoryInput): Promise<void> {
  const input = parseInput(values);
  await mutateLocalData((data) => {
    const category = data.categories.find((candidate) => candidate.id === id);
    if (!category) throw new AppError('category/missing', 'This category no longer exists.');
    assertUniqueName(data.categories, [input.name, input.nameEn, input.nameAr], id);
    category.name = input.name;
    // Explicit translations replace whatever the category had before; clearing
    // one falls back to the primary name again.
    if (input.nameEn) category.nameEn = input.nameEn;
    else delete category.nameEn;
    if (input.nameAr) category.nameAr = input.nameAr;
    else delete category.nameAr;
    category.icon = input.icon;
    category.color = input.color;
    category.updatedAt = Date.now();
    logActivity(data, 'category_updated', 'category', id, { name: category.name });
  }, ['categories', 'activityLogs']);
}

export async function deleteCategory(id: string): Promise<void> {
  await mutateLocalData((data) => {
    const category = data.categories.find((candidate) => candidate.id === id);
    if (!category) throw new AppError('category/missing', 'This category no longer exists.');
    const inUse =
      data.products.some((product) => product.categoryId === id) ||
      data.items.some((item) => item.categoryId === id) ||
      data.purchases.some((purchase) => purchase.categoryId === id);
    if (inUse) {
      throw new AppError(
        'category/in-use',
        'This category is used by products or purchases. Change them before deleting it.',
      );
    }
    data.categories = data.categories.filter((candidate) => candidate.id !== id);
    logActivity(data, 'category_deleted', 'category', id, { name: category.name });
  }, ['categories', 'activityLogs']);
}

/**
 * Sets or clears the monthly budget of a category. Clearing removes the field
 * rather than storing a zero, so "no budget" and "a budget of nothing" stay
 * different things.
 */
export async function setCategoryBudget(id: string, amountMinor: number | null): Promise<void> {
  await mutateLocalData((data) => {
    const category = data.categories.find((candidate) => candidate.id === id);
    if (!category) throw new AppError('category/missing', 'This category no longer exists.');
    if (amountMinor && amountMinor > 0) category.monthlyBudgetMinor = amountMinor;
    else delete category.monthlyBudgetMinor;
    category.updatedAt = Date.now();
    logActivity(data, 'category_updated', 'category', id, { monthlyBudgetMinor: amountMinor ?? 0 });
  }, ['categories', 'activityLogs']);
}
