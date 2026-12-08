import type { Product } from '@/types';
import { toAppError } from '@/services/errors';
import {
  LOCAL_HOUSEHOLD_ID,
  mutateLocalData,
  readLocalData,
  watchLocalRows,
  type LocalData,
} from '@/services/local/db';
import { normalizeText } from '@/utils/search';
import { createId } from '@/utils/id';
import type { ProductFormValues } from '@/utils/validation';

const byName = (a: Product, b: Product) => a.name.localeCompare(b.name);

/** Pure selector shared by every catalog consumer through `useLocalQuery`. */
export function selectProducts(data: LocalData): Product[] {
  return [...data.products].sort(byName);
}

export function watchProducts(
  _householdId: string,
  listener: (products: Product[]) => void,
  onError?: (error: unknown) => void,
): () => void {
  return watchLocalRows(
    (data) => data.products,
    (products) => listener([...products].sort(byName)),
    onError,
  );
}

export function watchProduct(
  _householdId: string,
  productId: string,
  listener: (product: Product | null) => void,
  onError?: (error: unknown) => void,
): () => void {
  return watchLocalRows(
    (data) => data.products,
    (products) => listener(products.find((product) => product.id === productId) ?? null),
    onError,
  );
}

/** Persists the user's favorite choice alongside the product catalog. */
export async function toggleProductFavorite(
  _householdId: string,
  productId: string,
): Promise<boolean> {
  try {
    let favorite = false;
    await mutateLocalData((data) => {
      const product = data.products.find((row) => row.id === productId);
      if (!product) throw new Error('Product not found.');
      favorite = !product.isFavorite;
      product.isFavorite = favorite;
      product.updatedAt = Date.now();
    }, ['products']);
    return favorite;
  } catch (error) {
    throw toAppError(error, 'Unable to update the favorite');
  }
}

/** All names a product can be recognized by, normalized for comparison. */
function productNames(values: CreateProductInput): string[] {
  return [...new Set(
    [values.name, values.nameEn, values.nameAr]
      .filter((value): value is string => typeof value === 'string' && value.length > 0)
      .map(normalizeText)
      .filter(Boolean),
  )];
}

function matchesAnyName(product: Product, normalizedNames: readonly string[]): boolean {
  const terms = new Set(product.normalizedNames.map(normalizeText));
  for (const value of [product.name, product.nameEn, product.nameAr]) {
    if (value) terms.add(normalizeText(value));
  }
  return normalizedNames.some((name) => terms.has(name));
}

export async function findProductByName(_householdId: string, name: string): Promise<Product | null> {
  const normalized = normalizeText(name);
  if (!normalized) return null;
  const data = await readLocalData();
  return data.products.find((product) => matchesAnyName(product, [normalized])) ?? null;
}

export interface CreateProductResult {
  productId: string;
  created: boolean;
}

/** Bilingual names are optional so existing callers can create a single-name product. */
export type CreateProductInput = Omit<ProductFormValues, 'nameEn' | 'nameAr'> &
  Partial<Pick<ProductFormValues, 'nameEn' | 'nameAr'>>;

/** Reuses an existing product when any of the supplied names already exists. */
export async function createProduct(
  _householdId: string,
  uid: string,
  values: CreateProductInput,
): Promise<CreateProductResult> {
  try {
    const names = productNames(values);
    const data = await readLocalData();
    const existing = data.products.find((product) => matchesAnyName(product, names));
    if (existing) return { productId: existing.id, created: false };

    const primaryName = values.name ?? values.nameEn ?? values.nameAr;
    if (!primaryName) throw new Error('A product name is required.');
    const id = createId();
    await mutateLocalData((data) => {
      const now = Date.now();
      data.products.push({
        id,
        householdId: LOCAL_HOUSEHOLD_ID,
        name: primaryName,
        nameEn: values.nameEn,
        nameAr: values.nameAr,
        normalizedNames: names,
        categoryId: values.categoryId,
        defaultUnit: values.defaultUnit,
        customUnit: values.customUnit,
        imageUrl: undefined,
        lastKnownPriceMinor: undefined,
        lastPurchasedAt: undefined,
        createdBy: uid,
        createdAt: now,
        updatedAt: now,
        isActive: true,
        purchaseCount: 0,
      });
    }, ['products']);
    return { productId: id, created: true };
  } catch (error) {
    throw toAppError(error, 'Unable to create the product');
  }
}
