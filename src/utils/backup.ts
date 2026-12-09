import { z } from 'zod';

import { AppError } from '@/services/errors';
import { isValidIsoDate } from './dates';
import type { LocalData } from '@/services/local/db';
import {
  ACTIVITY_ACTIONS,
  CURRENCIES,
  DUE_CATEGORIES,
  DUE_TYPES,
  ITEM_STATUSES,
  LANGUAGES,
  LIST_STATUSES,
  QUANTITY_UNITS,
  SAVINGS_KINDS,
  THEMES,
  type AppSettings,
} from '@/types';

/**
 * Full-device backup. Unlike the CSV export (a human-readable report) and the
 * shopping-list transfer file (a plan without money), this payload is the
 * complete local database plus the profile and preferences, so restoring it
 * reproduces the device exactly.
 */
export const BACKUP_FORMAT = 'family-expenses.backup';
export const BACKUP_VERSION = 1;

const id = z.string().trim().min(1).max(200);
const stamp = z.number().finite().nonnegative();
const text = (max: number) => z.string().max(max);
// Minor units are integers by definition. A hand-edited backup with 1234.5
// piasters used to be accepted and then rendered as a rounded amount.
const money = z.number().int();
const isoDate = (max: number) =>
  text(max).refine((value) => isValidIsoDate(value), 'Use YYYY-MM-DD');
const quantity = z.number().finite().nonnegative();

const shoppingListSchema = z.object({
  id,
  householdId: id,
  name: text(120).min(1),
  description: text(2000).optional(),
  shoppingDate: isoDate(40).optional(),
  status: z.enum(LIST_STATUSES),
  createdBy: id,
  createdAt: stamp,
  updatedAt: stamp,
  updatedBy: id,
  completedAt: stamp.optional(),
  itemCount: z.number().int().nonnegative(),
  purchasedCount: z.number().int().nonnegative(),
  estimatedTotalMinor: money,
  actualTotalMinor: money,
});

const shoppingListItemSchema = z.object({
  id,
  householdId: id,
  listId: id,
  productId: id.optional(),
  productNameSnapshot: text(200).min(1),
  quantity,
  unit: z.enum(QUANTITY_UNITS),
  customUnit: text(40).optional(),
  categoryId: id,
  notes: text(2000).optional(),
  status: z.enum(ITEM_STATUSES),
  addedBy: id,
  addedAt: stamp,
  updatedAt: stamp,
  updatedBy: id,
  purchaseId: id.optional(),
  expectedPriceMinor: money.optional(),
  actualQuantity: quantity.optional(),
  actualPriceMinor: money.optional(),
  actualUnitPriceMinor: money.optional(),
  purchasedBy: id.optional(),
  purchasedAt: stamp.optional(),
  storeName: text(120).optional(),
});

const categorySchema = z.object({
  id,
  householdId: id,
  name: text(120).min(1),
  nameEn: text(120).optional(),
  nameAr: text(120).optional(),
  icon: text(60),
  color: text(40),
  isActive: z.boolean(),
  isDefault: z.boolean(),
  createdAt: stamp,
  updatedAt: stamp,
});

const productSchema = z.object({
  id,
  householdId: id,
  name: text(200).min(1),
  nameEn: text(200).optional(),
  nameAr: text(200).optional(),
  normalizedNames: z.array(text(200)).max(20),
  categoryId: id,
  defaultUnit: z.enum(QUANTITY_UNITS),
  customUnit: text(40).optional(),
  imageUrl: text(2000).optional(),
  lastKnownPriceMinor: money.optional(),
  lastPurchasedAt: stamp.optional(),
  createdBy: id,
  createdAt: stamp,
  updatedAt: stamp,
  isActive: z.boolean(),
  purchaseCount: z.number().int().nonnegative(),
  isFavorite: z.boolean().optional(),
  notes: text(2000).optional(),
});

const purchaseSchema = z.object({
  id,
  householdId: id,
  operationId: id,
  itemId: id.optional(),
  outcome: z.enum(['purchased', 'partially_purchased', 'unavailable']).optional(),
  productId: id.optional(),
  productNameSnapshot: text(200).min(1),
  quantity,
  unit: z.enum(QUANTITY_UNITS),
  customUnit: text(40).optional(),
  totalPriceMinor: money,
  unitPriceMinor: money.optional(),
  purchasedAt: stamp,
  purchasedBy: id,
  shoppingListId: id.optional(),
  categoryId: id,
  storeName: text(120).optional(),
  notes: text(2000).optional(),
  correctionOf: id.optional(),
  previousTotalPriceMinor: money.optional(),
  previousUnitPriceMinor: money.optional(),
  correctedAt: stamp.optional(),
});

const purchaseIntentSchema = z.object({
  id,
  householdId: id,
  listId: id,
  itemId: id,
  productId: id.optional(),
  productNameSnapshot: text(200).min(1),
  outcome: z.enum(['purchased', 'partially_purchased', 'unavailable']),
  quantity,
  requestedQuantity: quantity.optional(),
  unit: z.enum(QUANTITY_UNITS),
  customUnit: text(40).optional(),
  totalPriceMinor: money,
  categoryId: id,
  storeName: text(120).optional(),
  notes: text(2000).optional(),
  status: z.enum(['pending', 'processed', 'failed']),
  requestedBy: id,
  createdAt: stamp,
  processedAt: stamp.optional(),
  purchaseId: id.optional(),
  error: text(2000).optional(),
});

const savingsAssetSchema = z.object({
  id,
  householdId: id,
  kind: z.enum(SAVINGS_KINDS),
  name: text(120).min(1),
  currency: z.enum(CURRENCIES),
  amountMinor: money,
  grams: quantity.optional(),
  karat: z.number().finite().min(1).max(24).optional(),
  pricePerGramMinor: money.optional(),
  originalBaseValueMinor: money.optional(),
  originalBaseCurrency: z.enum(CURRENCIES).optional(),
  place: text(120).optional(),
  notes: text(2000).optional(),
  createdBy: id,
  createdAt: stamp,
  updatedAt: stamp,
});

const duePaymentSchema = z.object({
  id,
  amountMinor: money,
  paidAt: stamp,
  note: text(2000).optional(),
  createdAt: stamp,
});

const dueSchema = z.object({
  id,
  householdId: id,
  type: z.enum(DUE_TYPES),
  person: text(120).min(1),
  amountMinor: money,
  description: text(2000).optional(),
  dueDate: isoDate(40).optional(),
  category: z.enum(DUE_CATEGORIES),
  notes: text(2000).optional(),
  payments: z.array(duePaymentSchema).max(1000),
  createdBy: id,
  updatedBy: id,
  createdAt: stamp,
  updatedAt: stamp,
});

const activityLogSchema = z.object({
  id,
  householdId: id,
  action: z.enum(ACTIVITY_ACTIONS),
  entityType: text(80),
  entityId: text(200),
  performedBy: id,
  createdAt: stamp,
  metadata: z.record(
    z.string(),
    z.union([z.string(), z.number(), z.boolean(), z.null()]),
  ),
});

export const backupPreferencesSchema = z.object({
  theme: z.enum(THEMES),
  currency: z.enum(CURRENCIES),
  language: z.enum(LANGUAGES),
  hideAmounts: z.boolean(),
  // Backups written before the switch existed keep live rates on.
  liveRates: z.boolean().default(true),
});

export const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(BACKUP_VERSION),
  exportedAt: stamp,
  profile: z.object({ displayName: text(120) }),
  preferences: backupPreferencesSchema,
  data: z.object({
    categories: z.array(categorySchema).max(5000),
    shoppingLists: z.array(shoppingListSchema).max(5000),
    items: z.array(shoppingListItemSchema).max(50_000),
    products: z.array(productSchema).max(50_000),
    purchases: z.array(purchaseSchema).max(50_000),
    purchaseIntents: z.array(purchaseIntentSchema).max(50_000),
    savings: z.array(savingsAssetSchema).max(5000),
    dues: z.array(dueSchema).max(5000),
    activityLogs: z.array(activityLogSchema).max(50_000),
  }),
});

export type BackupFile = z.infer<typeof backupSchema>;

export interface BackupMeta {
  displayName: string;
  preferences: AppSettings;
}

/** Snapshot of everything the device owns, ready to be written to a file. */
export function buildBackup(data: LocalData, meta: BackupMeta, exportedAt = Date.now()): BackupFile {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt,
    profile: { displayName: meta.displayName },
    preferences: meta.preferences,
    data: {
      categories: data.categories,
      shoppingLists: data.shoppingLists,
      items: data.items,
      products: data.products,
      purchases: data.purchases,
      purchaseIntents: data.purchaseIntents,
      savings: data.savings,
      dues: data.dues,
      activityLogs: data.activityLogs,
    },
  };
}

/**
 * Validates a picked file. Throws an `AppError` with a message the UI can show
 * when the file is unrelated, truncated or from a newer backup format.
 */
export function parseBackup(rawText: string): BackupFile {
  let raw: unknown;
  try {
    raw = JSON.parse(rawText);
  } catch {
    throw new AppError('backup/invalid', 'This file is not a Family Expenses backup.');
  }

  const envelope = raw as { format?: unknown; version?: unknown } | null;
  if (envelope?.format === BACKUP_FORMAT && envelope.version !== BACKUP_VERSION) {
    throw new AppError(
      'backup/version',
      'This backup was created by a newer version of the app.',
    );
  }

  const parsed = backupSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError('backup/invalid', 'This file is not a Family Expenses backup.');
  }
  return parsed.data;
}

/**
 * Turns a parsed backup into the local store shape. `seededProducts` is set so
 * the loader does not merge the bundled catalog into a restored backup.
 */
export function backupToLocalData(backup: BackupFile): LocalData {
  return {
    version: 1,
    categories: backup.data.categories,
    shoppingLists: backup.data.shoppingLists,
    items: backup.data.items,
    products: backup.data.products,
    purchases: backup.data.purchases,
    purchaseIntents: backup.data.purchaseIntents,
    savings: backup.data.savings,
    dues: backup.data.dues,
    activityLogs: backup.data.activityLogs,
    seededProducts: true,
  };
}

/** Counts used by the restore confirmation so the user knows what is replaced. */
export function backupSummary(backup: BackupFile): {
  lists: number;
  products: number;
  purchases: number;
  savings: number;
  dues: number;
} {
  return {
    lists: backup.data.shoppingLists.length,
    products: backup.data.products.length,
    purchases: backup.data.purchases.length,
    savings: backup.data.savings.length,
    dues: backup.data.dues.length,
  };
}
