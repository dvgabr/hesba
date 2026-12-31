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
  TEMPLATE_REPEATS,
  THEMES,
  ZAKAT_ASSET_TYPES,
  ZAKAT_AUDIT_ACTIONS,
  ZAKAT_COLLECTABILITY,
  ZAKAT_CYCLE_STATUSES,
  ZAKAT_ENTITY_TYPES,
  ZAKAT_HAWL_POLICIES,
  ZAKAT_INVESTMENT_KINDS,
  ZAKAT_LIABILITY_DEDUCTIONS,
  ZAKAT_LIABILITY_TYPES,
  ZAKAT_NISAB_STANDARDS,
  ZAKAT_PAYMENT_METHODS,
  ZAKAT_RECIPIENT_CATEGORIES,
  type AppSettings,
  type ZakatState,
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

/** One row of a list template: what to buy, never a price. */
const templateItemSchema = z.object({
  productName: text(200).min(1),
  quantity,
  unit: z.enum(QUANTITY_UNITS),
  customUnit: text(40).optional(),
  categoryId: id,
});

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
  isTemplate: z.boolean().optional(),
  templateItems: z.array(templateItemSchema).max(2000).optional(),
  templateRepeat: z.enum(TEMPLATE_REPEATS).optional(),
  templateNextDate: isoDate(40).optional(),
});

/**
 * A picture attached to a shopping-list item's note. Only the reference travels in the
 * backup: the file itself lives in the app's document directory, which a JSON
 * backup does not carry (same rule as the CSV export).
 */
const noteImageSchema = z.object({
  id,
  fileName: text(200).min(1),
  width: quantity,
  height: quantity,
  createdAt: stamp,
  createdBy: id,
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
  noteImages: z.array(noteImageSchema).max(50).optional(),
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
  monthlyBudgetMinor: money.positive().optional(),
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
  synonyms: z.array(text(200)).max(20).optional(),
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
  imageFileName: text(200).optional(),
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
  noteImages: z.array(noteImageSchema).max(50).optional(),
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
  noteImages: z.array(noteImageSchema).max(50).optional(),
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

const zakatAssetSchema = z.object({
  id,
  name: text(200).min(1),
  type: z.enum(ZAKAT_ASSET_TYPES),
  currency: z.enum(CURRENCIES),
  valueMinor: money,
  originalAmountMinor: money.optional(),
  fxRate: z.number().finite().positive().optional(),
  grams: quantity.optional(),
  karat: z.number().int().min(1).max(24).optional(),
  purity: z.number().finite().min(0).max(1).optional(),
  investmentKind: z.enum(ZAKAT_INVESTMENT_KINDS).optional(),
  collectability: z.enum(ZAKAT_COLLECTABILITY).optional(),
  debtor: text(120).optional(),
  expectedCollectionDate: isoDate(40).optional(),
  isZakatable: z.boolean(),
  notes: text(2000).optional(),
  savingsId: id.optional(),
  savingsUpdatedAt: stamp.optional(),
  createdAt: stamp,
  updatedAt: stamp,
});

const zakatLiabilitySchema = z.object({
  id,
  description: text(200).min(1),
  type: z.enum(ZAKAT_LIABILITY_TYPES),
  totalMinor: money,
  dueMinor: money,
  dueDate: isoDate(40).optional(),
  notes: text(2000).optional(),
  createdAt: stamp,
  updatedAt: stamp,
});

const zakatPaymentSchema = z.object({
  id,
  cycleId: id,
  amountMinor: money,
  currency: z.enum(CURRENCIES),
  paymentDate: isoDate(40),
  recipientName: text(120).optional(),
  recipientCategory: z.enum(ZAKAT_RECIPIENT_CATEGORIES).optional(),
  paymentMethod: z.enum(ZAKAT_PAYMENT_METHODS),
  notes: text(2000).optional(),
  receiptUri: text(2000).optional(),
  advance: z.boolean().optional(),
  createdAt: stamp,
  updatedAt: stamp,
});

const zakatAuditLogSchema = z.object({
  id,
  entityType: z.enum(ZAKAT_ENTITY_TYPES),
  entityId: id,
  action: z.enum(ZAKAT_AUDIT_ACTIONS),
  previousValue: text(20_000).optional(),
  newValue: text(20_000).optional(),
  createdAt: stamp,
});

/**
 * A cycle is immutable once confirmed. Its nested snapshots and breakdown are
 * stored verbatim (`z.unknown()`) so a restore keeps the exact historical
 * calculation instead of re-deriving it under today's rules.
 */
const zakatCycleSchema = z.object({
  id,
  startDate: isoDate(40),
  dueDate: isoDate(40),
  hijriYear: z.number().int(),
  hijriMonth: z.number().int().min(1).max(12),
  hijriDay: z.number().int().min(1).max(30),
  nisabStandard: z.enum(ZAKAT_NISAB_STANDARDS),
  nisabValueMinor: money,
  goldPricePerGramMinor: money,
  silverPricePerGramMinor: money,
  totalAssetsMinor: money,
  eligibleAssetsMinor: money,
  excludedAssetsMinor: money,
  applicableLiabilitiesMinor: money,
  netZakatableWealthMinor: money,
  rateBasisPoints: z.number().int().nonnegative(),
  totalZakatDueMinor: money,
  totalPaidMinor: money,
  remainingMinor: money,
  assetSnapshot: z.array(z.unknown()),
  liabilitySnapshot: z.array(z.unknown()),
  breakdown: z.unknown(),
  policySnapshot: z.unknown(),
  calculationPolicyVersion: text(40),
  status: z.enum(ZAKAT_CYCLE_STATUSES),
  confirmedAt: stamp,
  archivedAt: stamp.optional(),
  notes: text(2000).optional(),
  correctionOf: id.optional(),
  createdAt: stamp,
  updatedAt: stamp,
});

const zakatPolicySchema = z.object({
  nisabStandard: z.enum(ZAKAT_NISAB_STANDARDS),
  nisabGoldGrams: quantity,
  nisabSilverGrams: quantity,
  rateBasisPoints: z.number().int().nonnegative(),
  liabilityDeduction: z.enum(ZAKAT_LIABILITY_DEDUCTIONS),
  longTermInvestments: z.enum(['include', 'exclude']),
  doubtfulReceivables: z.enum(['include', 'exclude']),
  hawlContinuity: z.enum(ZAKAT_HAWL_POLICIES),
});

const zakatStateSchema = z.object({
  id,
  profile: z.object({
    schedulingMode: z.enum(['fixed', 'dynamic', 'manual']),
    calendar: z.enum(['hijri', 'gregorian']),
    policy: zakatPolicySchema,
    fixedHijriMonth: z.number().int().min(1).max(12).optional(),
    fixedHijriDay: z.number().int().min(1).max(30).optional(),
    nisabReachedDate: isoDate(40).optional(),
    hawlStartDate: isoDate(40).optional(),
    manualDueDate: isoDate(40).optional(),
    goldPricePerGramMinor: money,
    silverPricePerGramMinor: money,
    pricesUpdatedAt: stamp.optional(),
    pricesSource: z.enum(['manual', 'market']).optional(),
    reminders: z.object({
      nisabReached: z.boolean(),
      hawlStarted: z.boolean(),
      days30: z.boolean(),
      days7: z.boolean(),
      dueDay: z.boolean(),
      unpaidBalance: z.boolean(),
      partialPayment: z.boolean(),
      annualAssetReview: z.boolean(),
    }),
    currency: z.enum(CURRENCIES),
    ignoredSavingsIds: z.array(id).max(5000).optional(),
    updatedAt: stamp,
  }),
  assets: z.array(zakatAssetSchema).max(5000),
  liabilities: z.array(zakatLiabilitySchema).max(5000),
  cycles: z.array(zakatCycleSchema).max(5000),
  payments: z.array(zakatPaymentSchema).max(50_000),
  auditLogs: z.array(zakatAuditLogSchema).max(20_000),
});

export const backupPreferencesSchema = z.object({
  theme: z.enum(THEMES),
  currency: z.enum(CURRENCIES),
  language: z.enum(LANGUAGES),
  hideAmounts: z.boolean(),
  // Backups written before the switch existed keep live rates on.
  liveRates: z.boolean().default(true),
  // A restored backup never turns the app lock on by itself.
  appLock: z.boolean().default(false),
  // Reminders are a device choice too, and asking the OS again is cheap.
  reminders: z.boolean().default(false),
  // Dashboard sections default to visible for the same reason.
  homeShowSavings: z.boolean().default(true),
  homeShowZakat: z.boolean().default(true),
  homeShowTrend: z.boolean().default(true),
  homeShowCategory: z.boolean().default(true),
  homeShowDues: z.boolean().default(true),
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
    // Backups written before Zakat existed restore with an empty feature.
    zakat: z.array(zakatStateSchema).max(1).default([]),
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
      zakat: data.zakat,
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
    zakat: backup.data.zakat as ZakatState[],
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
  zakat: number;
} {
  return {
    lists: backup.data.shoppingLists.length,
    products: backup.data.products.length,
    purchases: backup.data.purchases.length,
    savings: backup.data.savings.length,
    dues: backup.data.dues.length,
    zakat: backup.data.zakat.length,
  };
}
