import type { Product } from '@/types';
import { toAppError } from '@/services/errors';
import {
  LOCAL_HOUSEHOLD_ID,
  mutateLocalData,
  readLocalData,
  watchLocalRows,
} from '@/services/local/db';
import { normalizeText } from '@/utils/search';
import { createId } from '@/utils/id';
import type { ProductFormValues } from '@/utils/validation';

export function watchProducts(
  _householdId: string,
  listener: (products: Product[]) => void,
  onError?: (error: unknown) => void,
): () => void {
  return watchLocalRows(
    (data) => data.products,
    (products) => listener([...products].sort((a, b) => a.name.localeCompare(b.name))),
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

export async function findProductByName(_householdId: string, name: string): Promise<Product | null> {
  const normalized = normalizeText(name);
  if (!normalized) return null;
  const data = await readLocalData();
  return data.products.find((product) => product.normalizedNames.includes(normalized)) ?? null;
}

export interface CreateProductResult {
  productId: string;
  created: boolean;
}

/** Reuses an exact normalized name before adding a new catalog entry. */
export async function createProduct(
  _householdId: string,
  uid: string,
  values: ProductFormValues,
): Promise<CreateProductResult> {
  try {
    const existing = await findProductByName(_householdId, values.name);
    if (existing) return { productId: existing.id, created: false };

    const id = createId();
    const names = [values.name].map(normalizeText);
    await mutateLocalData((data) => {
      const now = Date.now();
      data.products.push({
        id,
        householdId: LOCAL_HOUSEHOLD_ID,
        name: values.name,
        normalizedNames: [...new Set(names)],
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
    });
    return { productId: id, created: true };
  } catch (error) {
    throw toAppError(error, 'Unable to create the product');
  }
}
