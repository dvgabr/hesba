import type { Product } from '@/types';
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
import { normalizeText } from '@/utils/search';
import { compareText, productMatchesAnyName } from './productMatching';
import { summarizeProductPurchases } from '@/features/purchases/productSummary';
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

export async function findProductByName(_householdId: string, name: string): Promise<Product | null> {
  const normalized = normalizeText(name);
  if (!normalized) return null;
  const data = await readLocalData();
  return data.products.find((product) => productMatchesAnyName(product, [normalized])) ?? null;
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
    const existing = data.products.find((product) => productMatchesAnyName(product, names));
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
        synonyms: values.synonyms && values.synonyms.length > 0 ? values.synonyms : undefined,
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
  const duplicateNames = [...names, ...(values.synonyms ?? [])];
  const before = await readLocalData();
  const duplicate = before.products.find(
    (product) => product.id !== productId && productMatchesAnyName(product, duplicateNames),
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
        synonyms: values.synonyms === undefined
          ? product.synonyms
          : values.synonyms.length > 0
            ? values.synonyms
            : undefined,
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

export interface MergeProductResult {
  /** The product that remains and now owns both histories. */
  productId: string;
  /** List rows moved over from the removed product. */
  movedRows: number;
  /** Purchase records moved over from the removed product. */
  movedPurchases: number;
  /** The removed product's picture when the target kept its own; delete after commit. */
  removedProductImage: string | null;
}

/**
 * Folds one product into another when a rename would collide with an existing
 * name.
 *
 * The target record stays; every list row, purchase and purchase attempt that
 * pointed at the source is repointed to it and carries the target's name and
 * category, so price history, spending reports and pending rows read as one
 * product. Missing details on the target (picture, notes, bilingual name) are
 * filled from the source, and any name either product was known by remains
 * searchable. The picture file that stops being referenced is reported back so
 * the caller deletes it only after this mutation commits.
 */
export async function mergeProducts(
  _householdId: string,
  uid: string,
  sourceProductId: string,
  targetProductId: string,
): Promise<MergeProductResult> {
  if (sourceProductId === targetProductId) {
    throw new AppError('product/merge-self', 'A product cannot be merged into itself.');
  }
  try {
    return await mutateLocalData((data) => {
      const source = data.products.find((row) => row.id === sourceProductId);
      if (!source) throw new AppError('product/missing', 'This product no longer exists.');
      const target = data.products.find((row) => row.id === targetProductId);
      if (!target) {
        throw new AppError('product/missing', 'The product to merge into no longer exists.');
      }

      const now = Date.now();
      let movedRows = 0;
      let movedPurchases = 0;

      for (const item of data.items) {
        if (item.productId === sourceProductId) {
          item.productId = targetProductId;
          item.productNameSnapshot = target.name;
          if (item.categoryId !== target.categoryId) {
            item.categoryId = target.categoryId;
            item.updatedAt = now;
            item.updatedBy = uid;
          }
          movedRows += 1;
        }
      }

      // Lists touched by either side need fresh estimates: moved rows now read
      // the target's price, and the target's price may have changed.
      const touchedLists = new Set(
        data.items
          .filter((item) => item.productId === targetProductId)
          .map((item) => item.listId),
      );

      for (const purchase of data.purchases) {
        if (purchase.productId !== sourceProductId) continue;
        purchase.productId = targetProductId;
        purchase.productNameSnapshot = target.name;
        purchase.categoryId = target.categoryId;
        movedPurchases += 1;
      }

      for (const intent of data.purchaseIntents) {
        if (intent.productId !== sourceProductId) continue;
        intent.productId = targetProductId;
        intent.productNameSnapshot = target.name;
        intent.categoryId = target.categoryId;
      }

      const mergedNames = new Set<string>();
      for (const product of [target, source]) {
        for (const name of [
          product.name,
          product.nameEn,
          product.nameAr,
          ...product.normalizedNames,
        ]) {
          if (!name) continue;
          const normalized = normalizeText(name);
          if (normalized) mergedNames.add(normalized);
        }
      }
      target.normalizedNames = [...mergedNames];
      const mergedSynonyms = new Map<string, string>();
      for (const product of [target, source]) {
        for (const synonym of product.synonyms ?? []) {
          const normalized = normalizeText(synonym);
          if (normalized && !mergedNames.has(normalized) && !mergedSynonyms.has(normalized)) {
            mergedSynonyms.set(normalized, synonym);
          }
        }
      }
      target.synonyms = mergedSynonyms.size > 0 ? [...mergedSynonyms.values()] : undefined;
      if (
        !target.nameEn &&
        source.nameEn &&
        normalizeText(source.nameEn) !== normalizeText(target.name)
      ) {
        target.nameEn = source.nameEn;
      }
      if (
        !target.nameAr &&
        source.nameAr &&
        normalizeText(source.nameAr) !== normalizeText(target.name)
      ) {
        target.nameAr = source.nameAr;
      }
      if (!target.notes && source.notes) target.notes = source.notes;
      target.isFavorite = Boolean(target.isFavorite || source.isFavorite);
      // Merging an active product into an archived duplicate should leave a
      // usable catalog entry rather than silently resurrecting nothing.
      target.isActive = Boolean(target.isActive || source.isActive);

      let removedProductImage: string | null = null;
      if (!target.imageFileName && source.imageFileName) {
        target.imageFileName = source.imageFileName;
      } else if (
        target.imageFileName &&
        source.imageFileName &&
        target.imageFileName !== source.imageFileName
      ) {
        removedProductImage = source.imageFileName;
      }

      const summary = summarizeProductPurchases(
        data.purchases.filter((purchase) => purchase.productId === targetProductId),
      );
      if (summary.purchaseCount > 0) {
        target.lastKnownPriceMinor = summary.lastKnownPriceMinor;
        target.lastPurchasedAt = summary.lastPurchasedAt;
        target.purchaseCount = summary.purchaseCount;
      } else {
        target.purchaseCount = 0;
        target.lastPurchasedAt = undefined;
        if (target.lastKnownPriceMinor === undefined) {
          target.lastKnownPriceMinor = source.lastKnownPriceMinor;
        }
      }
      target.updatedAt = now;

      data.products = data.products.filter((row) => row.id !== sourceProductId);

      for (const list of data.shoppingLists) {
        if (!touchedLists.has(list.id)) continue;
        recalculateListTotals(data, list);
        list.updatedAt = now;
        list.updatedBy = uid;
      }

      logActivity(data, 'product_merged', 'product', targetProductId, {
        name: target.name,
        mergedName: source.name,
        movedRows,
        movedPurchases,
      });

      return {
        productId: targetProductId,
        movedRows,
        movedPurchases,
        removedProductImage,
      };
    }, ['products', 'items', 'purchases', 'purchaseIntents', 'shoppingLists', 'activityLogs']);
  } catch (error) {
    throw toAppError(error, 'Unable to merge the products');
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
 * Sets, replaces or clears the product's one picture.
 *
 * The file is copied into the app's own folder first (see
 * `services/local/noteImages`), so this only stores the name; the caller deletes
 * the previous file once this write is committed. One picture serves the
 * catalogue card, the product screen and the item row in a list, because all
 * three read the same product record.
 */
export async function setProductImage(
  _householdId: string,
  _uid: string,
  productId: string,
  fileName: string | null,
): Promise<string | null> {
  try {
    return await mutateLocalData((data) => {
      const product = data.products.find((row) => row.id === productId);
      if (!product) throw new AppError('product/missing', 'This product no longer exists.');
      const previous = product.imageFileName ?? null;
      product.imageFileName = fileName ?? undefined;
      product.updatedAt = Date.now();
      return previous;
    }, ['products']);
  } catch (error) {
    throw toAppError(error, 'Unable to save the picture');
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
 * The product's picture goes with it. Its name is removed here, in the same
 * transaction as the product, and comes back so the caller can delete the file
 * once the row is really gone: the filesystem cannot join a database
 * transaction, so deleting the file first could leave a product pointing at
 * nothing if the write then failed.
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
      const removedProductImage = product.imageFileName ?? null;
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
        hadImage: removedProductImage !== null,
      });
      return { removedRows: dependents.pendingRows, removedProductImage };
    }, ['products', 'items', 'purchaseIntents', 'shoppingLists', 'activityLogs']);
  } catch (error) {
    throw toAppError(error, 'Unable to delete the product');
  }
}

export interface DeleteProductResult {
  /** Open list rows that went with the product. */
  removedRows: number;
  /** The picture whose file the caller should delete now that the row is gone. */
  removedProductImage: string | null;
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
