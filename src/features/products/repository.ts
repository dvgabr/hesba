import type { Product, ProductNoteImage } from '@/types';
import { AppError, toAppError } from '@/services/errors';
import {
  LOCAL_HOUSEHOLD_ID,
  logActivity,
  mutateLocalData,
  readLocalData,
  recalculateListTotals,
  watchLocalRows,
  type LocalData,
} from '@/services/local/db';
import { MAX_NOTE_IMAGES } from '@/utils/noteImages';
import { normalizeText } from '@/utils/search';
import { compareText } from './productMatching';
import { createId } from '@/utils/id';
import type { ProductEditFormValues, ProductFormValues } from '@/utils/validation';

const byName = (a: Product, b: Product) => compareText(a.name, b.name);

/**
 * Rows in the local store are updated in place (a purchase rewrites
 * `lastKnownPriceMinor` on the product object), so the catalog projection
 * copies each row. Memoized product cards then receive a new prop identity when
 * the row changed and stay put when it did not.
 */
export function selectProducts(data: LocalData): Product[] {
  return data.products.map((product) => ({ ...product })).sort(byName);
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
    if (existing) {
      // An archived product comes back when the same name is added again.
      if (!existing.isActive) {
        await mutateLocalData((live) => {
          const product = live.products.find((row) => row.id === existing.id);
          if (product) {
            product.isActive = true;
            product.updatedAt = Date.now();
          }
        }, ['products']);
      }
      return { productId: existing.id, created: false };
    }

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

/**
 * Edits every stored field of a product.
 *
 * Purchases and price history point at the product by id, so a rename or a
 * recategorisation never orphans them. Pending shopping-list rows are plans
 * rather than history, so they follow the product's new category.
 *
 * If the write fails, the previous values are put back in memory: a half-written
 * record that only exists on screen is worse than a refused save.
 */
export async function updateProduct(
  _householdId: string,
  uid: string,
  productId: string,
  values: ProductEditFormValues,
): Promise<{ productId: string }> {
  const names = productNames(values);
  const before = await readLocalData();
  const duplicate = before.products.find(
    (product) => product.id !== productId && matchesAnyName(product, names),
  );
  if (duplicate) {
    throw new AppError('product/duplicate', `"${duplicate.name}" already exists.`);
  }

  const previous: { value: Product | null } = { value: null };

  try {
    await mutateLocalData((data) => {
      const product = data.products.find((row) => row.id === productId);
      if (!product) throw new AppError('product/missing', 'This product no longer exists.');
      const primaryName = values.name ?? values.nameEn ?? values.nameAr;
      if (!primaryName) throw new AppError('product/name', 'A product name is required.');

      previous.value = { ...product };
      const now = Date.now();
      const renamed = product.name !== primaryName;
      const categoryChanged = product.categoryId !== values.categoryId;
      // A cleared price falls back to what the newest purchase actually cost,
      // so the estimate never keeps a number the user just deleted.
      const latestPurchase = values.lastKnownPrice === undefined
        ? [...data.purchases]
            .filter((purchase) => purchase.productId === productId && !purchase.correctionOf)
            .sort((a, b) => b.purchasedAt - a.purchasedAt)[0]
        : undefined;
      const lastKnownPriceMinor =
        values.lastKnownPrice ?? latestPurchase?.unitPriceMinor;

      Object.assign(product, {
        name: primaryName,
        nameEn: values.nameEn,
        nameAr: values.nameAr,
        normalizedNames: names,
        categoryId: values.categoryId,
        defaultUnit: values.defaultUnit,
        customUnit: values.defaultUnit === 'other' ? values.customUnit : undefined,
        lastKnownPriceMinor,
        isFavorite: values.isFavorite,
        notes: values.notes,
        updatedAt: now,
      });

      if (renamed) {
        for (const item of data.items) {
          if (item.productId === productId) item.productNameSnapshot = primaryName;
        }
        for (const purchase of data.purchases) {
          if (purchase.productId === productId) purchase.productNameSnapshot = primaryName;
        }
        for (const intent of data.purchaseIntents) {
          if (intent.productId === productId && intent.status === 'pending') {
            intent.productNameSnapshot = primaryName;
          }
        }
      }

      if (categoryChanged) {
        for (const item of data.items) {
          if (item.productId !== productId) continue;
          item.categoryId = values.categoryId;
          item.updatedAt = now;
          item.updatedBy = uid;
        }
        for (const purchase of data.purchases) {
          if (purchase.productId === productId) purchase.categoryId = values.categoryId;
        }
        for (const intent of data.purchaseIntents) {
          if (intent.productId === productId && intent.status === 'pending') {
            intent.categoryId = values.categoryId;
          }
        }
      }

      // The default unit and the price both feed the pending estimates.
      const touchedLists = new Set(
        data.items.filter((item) => item.productId === productId).map((item) => item.listId),
      );
      for (const list of data.shoppingLists) {
        if (touchedLists.has(list.id)) recalculateListTotals(data, list);
      }
    }, ['products', 'items', 'purchases', 'purchaseIntents', 'shoppingLists']);
    return { productId };
  } catch (error) {
    const restore = previous.value;
    if (restore) {
      await mutateLocalData((data) => {
        const product = data.products.find((row) => row.id === productId);
        if (product) Object.assign(product, restore);
      }, ['products']).catch(() => undefined);
    }
    throw toAppError(error, 'Unable to update the product');
  }
}

export interface ProductDependents {
  /** Purchase records: the spending and price history. */
  purchases: number;
  /** List rows already confirmed (bought or marked unavailable). */
  confirmedRows: number;
  /** List rows still open; plans, not history. */
  pendingRows: number;
}

/**
 * Attaches one already-saved picture to a product's note.
 *
 * The file is copied into the app's own folder before this runs (see
 * `services/local/noteImages`), so this only stores the row. The row is what
 * makes the picture part of the note: it is written to SQLite with the product,
 * so it is still there after a restart, and it keeps the note's text and its
 * pictures in one record that is saved or refused together.
 */
export async function addProductNoteImage(
  _householdId: string,
  uid: string,
  productId: string,
  image: Omit<ProductNoteImage, 'createdBy'>,
): Promise<ProductNoteImage> {
  try {
    return await mutateLocalData((data) => {
      const product = data.products.find((row) => row.id === productId);
      if (!product) throw new AppError('product/missing', 'This product no longer exists.');
      const rows = product.noteImages ?? [];
      if (rows.length >= MAX_NOTE_IMAGES) {
        throw new AppError(
          'product/note-images',
          `A note holds up to ${MAX_NOTE_IMAGES} pictures.`,
        );
      }
      const row: ProductNoteImage = { ...image, createdBy: uid };
      product.noteImages = [...rows, row];
      product.updatedAt = Date.now();
      return row;
    }, ['products']);
  } catch (error) {
    throw toAppError(error, 'Unable to save the picture');
  }
}

/**
 * Drops one picture from a product's note and returns the removed row, so the
 * caller can delete its file. A picture that is already gone is not an error:
 * two screens removing the same one must not fail the second time.
 */
export async function removeProductNoteImage(
  _householdId: string,
  productId: string,
  imageId: string,
): Promise<ProductNoteImage | null> {
  try {
    let removed: ProductNoteImage | null = null;
    await mutateLocalData((data) => {
      const product = data.products.find((row) => row.id === productId);
      if (!product) throw new AppError('product/missing', 'This product no longer exists.');
      const rows = product.noteImages ?? [];
      const row = rows.find((image) => image.id === imageId);
      if (!row) return;
      removed = row;
      product.noteImages = rows.filter((image) => image.id !== imageId);
      product.updatedAt = Date.now();
    }, ['products']);
    return removed;
  } catch (error) {
    throw toAppError(error, 'Unable to remove the picture');
  }
}

export function selectProductDependents(data: LocalData, productId: string): ProductDependents {
  const rows = data.items.filter((item) => item.productId === productId);
  return {
    purchases: data.purchases.filter((purchase) => purchase.productId === productId).length,
    confirmedRows: rows.filter((item) => item.status !== 'pending').length,
    pendingRows: rows.filter((item) => item.status === 'pending').length,
  };
}

/**
 * Deletes a product that was created by mistake.
 *
 * A product with purchases or confirmed list rows is refused: removing it would
 * orphan or erase spending history, so the caller offers `archiveProduct`
 * instead. A product that only sits on open list rows is removed together with
 * those rows (they are plans, not history) and the lists are re-totalled.
 * Every check runs before the first change, so a refusal changes nothing.
 *
 * The pictures attached to the note go with it. Their rows are removed here, in
 * the same transaction as the product, and the file names come back so the
 * caller can delete the files themselves once the row is really gone: the
 * filesystem cannot join a database transaction, so deleting a file first could
 * leave a note that points at nothing if the write then failed.
 */
export async function deleteProduct(
  _householdId: string,
  _uid: string,
  productId: string,
): Promise<DeleteProductResult> {
  try {
    return await mutateLocalData((data) => {
      const product = data.products.find((row) => row.id === productId);
      if (!product) throw new AppError('product/missing', 'This product no longer exists.');
      const dependents = selectProductDependents(data, productId);
      if (dependents.purchases > 0 || dependents.confirmedRows > 0) {
        throw new AppError(
          'product/has-history',
          'This product has purchases or confirmed list rows. Archive it instead.',
        );
      }

      const touchedLists = new Set<string>();
      for (const item of data.items) {
        if (item.productId === productId) touchedLists.add(item.listId);
      }
      const removedNoteImages = product.noteImages ?? [];
      data.items = data.items.filter((item) => item.productId !== productId);
      data.purchaseIntents = data.purchaseIntents.filter((intent) => intent.productId !== productId);
      data.products = data.products.filter((row) => row.id !== productId);
      const now = Date.now();
      for (const list of data.shoppingLists) {
        if (!touchedLists.has(list.id)) continue;
        recalculateListTotals(data, list);
        list.updatedAt = now;
      }
      logActivity(data, 'product_deleted', 'product', productId, {
        name: product.name,
        removedRows: dependents.pendingRows,
        removedNoteImages: removedNoteImages.length,
      });
      return { removedRows: dependents.pendingRows, removedNoteImages };
    }, ['products', 'items', 'purchaseIntents', 'shoppingLists', 'activityLogs']);
  } catch (error) {
    throw toAppError(error, 'Unable to delete the product');
  }
}

export interface DeleteProductResult {
  /** Open list rows that went with the product. */
  removedRows: number;
  /** Pictures whose files the caller should delete now that the row is gone. */
  removedNoteImages: ProductNoteImage[];
}

/** Hides a product from search and new lists while keeping every record that uses it. */
export async function archiveProduct(_householdId: string, productId: string): Promise<void> {
  try {
    await mutateLocalData((data) => {
      const product = data.products.find((row) => row.id === productId);
      if (!product) throw new AppError('product/missing', 'This product no longer exists.');
      product.isActive = false;
      product.isFavorite = false;
      product.updatedAt = Date.now();
      logActivity(data, 'product_archived', 'product', productId, { name: product.name });
    }, ['products', 'activityLogs']);
  } catch (error) {
    throw toAppError(error, 'Unable to archive the product');
  }
}
