/**
 * Domain types shared by UI, services and tests.
 * Timestamps are epoch milliseconds. Money is stored as an integer number of
 * minor units (piasters for EGP).
 */

export const USER_ROLES = ['admin', 'member'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const LIST_STATUSES = ['draft', 'active', 'completed', 'archived'] as const;
export type ListStatus = (typeof LIST_STATUSES)[number];

/** How often a list template makes a new list on its own. */
export const TEMPLATE_REPEATS = ['manual', 'weekly', 'monthly'] as const;
export type TemplateRepeat = (typeof TEMPLATE_REPEATS)[number];

export const ITEM_STATUSES = [
  'pending',
  'partially_purchased',
  'purchased',
  'unavailable',
] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export const QUANTITY_UNITS = [
  'kg',
  'g',
  'L',
  'ml',
  'piece',
  'pack',
  'bag',
  'box',
  'bottle',
  'carton',
  'dozen',
  'bunch',
  'jar',
  'can',
  'bar',
  'other',
] as const;
export type QuantityUnit = (typeof QUANTITY_UNITS)[number];

export const SAVINGS_KINDS = ['cash', 'money', 'gold'] as const;
export type SavingsKind = (typeof SAVINGS_KINDS)[number];

export const DUE_TYPES = ['payable', 'receivable'] as const;
export type DueType = (typeof DUE_TYPES)[number];

export const DUE_CATEGORIES = ['debt', 'installment', 'other'] as const;
export type DueCategory = (typeof DUE_CATEGORIES)[number];

export const LANGUAGES = ['en', 'ar'] as const;
export type Language = (typeof LANGUAGES)[number];

export const CURRENCIES = ['EGP', 'USD', 'SAR'] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];

export const THEMES = ['light', 'dark', 'system'] as const;
export type ThemePreference = (typeof THEMES)[number];

export const ACTIVITY_ACTIONS = [
  'list_created',
  'list_updated',
  'list_completed',
  'list_archived',
  'item_added',
  'item_updated',
  'item_removed',
  'item_unavailable',
  'purchase_finalized',
  'purchase_corrected',
  'purchase_undone',
  'product_deleted',
  'product_archived',
  'product_merged',
  'category_changed',
  'category_created',
  'category_updated',
  'category_deleted',
] as const;
export type ActivityAction = (typeof ACTIVITY_ACTIONS)[number];

export interface ShoppingList {
  id: string;
  householdId: string;
  name: string;
  description?: string;
  shoppingDate?: string;
  status: ListStatus;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
  updatedBy: string;
  completedAt?: number;
  itemCount: number;
  purchasedCount: number;
  /** Sum of last known unit prices for pending items; explicitly an estimate. */
  estimatedTotalMinor: number;
  /** Sum of actual purchase prices; authoritative expense value. */
  actualTotalMinor: number;
  /**
   * A saved blueprint rather than a real list. Templates are kept out of the
   * lists screens and only ever produce copies, so they never collect items or
   * spending of their own.
   */
  isTemplate?: boolean;
  /** Items copied into every list made from this template. */
  templateItems?: TemplateItem[];
  /** How often a list is created without being asked. `manual` means never. */
  templateRepeat?: TemplateRepeat;
  /** Local `YYYY-MM-DD` of the next automatic list; absent means on demand only. */
  templateNextDate?: string;
}

/** One row of a list template: what to buy and how much, never a price. */
export interface TemplateItem {
  productName: string;
  quantity: number;
  unit: QuantityUnit;
  customUnit?: string;
  categoryId: string;
}

export interface ShoppingListItem {
  id: string;
  householdId: string;
  listId: string;
  productId?: string;
  productNameSnapshot: string;
  quantity: number;
  unit: QuantityUnit;
  customUnit?: string;
  categoryId: string;
  notes?: string;
  /** Pictures that belong to this item's note, added from the list itself. */
  noteImages?: NoteImage[];
  status: ItemStatus;
  addedBy: string;
  addedAt: number;
  updatedAt: number;
  updatedBy: string;
  purchaseId?: string;
  /** Price typed while planning (quick add); used for the estimate until purchased. */
  expectedPriceMinor?: number;
  actualQuantity?: number;
  actualPriceMinor?: number;
  /** Unit price entered at purchase time; `actualPriceMinor` is quantity × this. */
  actualUnitPriceMinor?: number;
  purchasedBy?: string;
  purchasedAt?: number;
  storeName?: string;
}

export interface Category {
  id: string;
  householdId: string;
  /** Primary display name, used as the fallback for both languages. */
  name: string;
  /** Optional English display name; falls back to `name`. */
  nameEn?: string;
  /** Optional Arabic display name; falls back to `name`. */
  nameAr?: string;
  icon: string;
  color: string;
  isActive: boolean;
  isDefault: boolean;
  /** Optional monthly spending limit for this category, in minor units. */
  monthlyBudgetMinor?: number;
  createdAt: number;
  updatedAt: number;
}

export interface Product {
  id: string;
  householdId: string;
  name: string;
  nameEn?: string;
  nameAr?: string;
  normalizedNames: string[];
  /**
   * User-entered alternate names / command words that should resolve to this
   * product and auto-correct to its catalogue name in Quick Add and search.
   */
  synonyms?: string[];
  categoryId: string;
  defaultUnit: QuantityUnit;
  customUnit?: string;
  imageUrl?: string;
  lastKnownPriceMinor?: number;
  lastPurchasedAt?: number;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
  isActive: boolean;
  purchaseCount: number;
  /** User-picked favorites shown prominently in the products screen. */
  isFavorite?: boolean;
  /** Free-text note about the product itself (brand, where it is cheapest, size to buy). */
  notes?: string;
  /**
   * The product's one picture, as a file name inside the app's pictures folder.
   * Shown on the catalogue card, on the product screen and on the item row in a
   * list. `imageUrl` stays reserved for a link to a picture elsewhere; nothing
   * writes it today.
   */
  imageFileName?: string;
}

/**
 * One picture attached to a shopping-list item's note. A catalogue product has
 * a single picture of its own (`Product.imageFileName`) instead of a gallery.
 *
 * Only the file *name* is stored, never an absolute path: on iOS the app's
 * container moves between installs and updates, so a saved `file:///…` uri would
 * point at a file that no longer exists. The folder is resolved from
 * `Paths.document` every time the picture is read.
 */
export interface NoteImage {
  id: string;
  /** File name inside the note-pictures folder of the app's document directory. */
  fileName: string;
  /** Pixel size when it was added; 0 when the picker did not report one. */
  width: number;
  height: number;
  createdAt: number;
  createdBy: string;
}

export interface Purchase {
  id: string;
  householdId: string;
  operationId: string;
  /** Shopping-list item that produced this purchase; also the idempotency key. */
  itemId?: string;
  outcome?: PurchaseOutcome;
  productId?: string;
  productNameSnapshot: string;
  quantity: number;
  unit: QuantityUnit;
  customUnit?: string;
  totalPriceMinor: number;
  /** Total / quantity, rounded to minor units; may be undefined for zero quantity. */
  unitPriceMinor?: number;
  purchasedAt: number;
  purchasedBy: string;
  shoppingListId?: string;
  categoryId: string;
  storeName?: string;
  notes?: string;
  /** Pictures attached to the purchase note, shown with its purchase history. */
  noteImages?: NoteImage[];
  /** Set on reversal records. */
  correctionOf?: string;
  /** Audit trail for in-place corrections of a finalized purchase. */
  previousTotalPriceMinor?: number;
  previousUnitPriceMinor?: number;
  correctedAt?: number;
}

export type PurchaseIntentStatus = 'pending' | 'processed' | 'failed';
export type PurchaseOutcome = 'purchased' | 'partially_purchased' | 'unavailable';

/** Idempotent local record of a purchase finalization attempt. */
export interface PurchaseIntent {
  id: string;
  householdId: string;
  listId: string;
  itemId: string;
  productId?: string;
  productNameSnapshot: string;
  outcome: PurchaseOutcome;
  /** Quantity actually obtained; for `unavailable` this is zero. */
  quantity: number;
  /** Original requested quantity, retained for audit and partial purchases. */
  requestedQuantity?: number;
  unit: QuantityUnit;
  customUnit?: string;
  totalPriceMinor: number;
  categoryId: string;
  storeName?: string;
  notes?: string;
  /** Pictures kept on the attempt when the item was marked unavailable. */
  noteImages?: NoteImage[];
  status: PurchaseIntentStatus;
  requestedBy: string;
  createdAt: number;
  processedAt?: number;
  purchaseId?: string;
  error?: string;
}

/**
 * One record of value the household keeps outside the shopping flow.
 *
 * `amountMinor` is always the value in the app currency at the time the record
 * was saved. For gold it is derived from weight and price per gram so a record
 * stays meaningful even if the gold price changes later.
 */
export interface SavingsAsset {
  id: string;
  householdId: string;
  kind: SavingsKind;
  name: string;
  /** Currency the value and gold price are recorded in. */
  currency: CurrencyCode;
  /** Value of the whole record in minor units (cash amount or gold value). */
  amountMinor: number;
  /** Gold only: weight in grams. */
  grams?: number;
  /** Gold only: purity label, 1–24. */
  karat?: number;
  /** Gold only: price of one gram at the recorded karat, in minor units. */
  pricePerGramMinor?: number;
  /**
   * Cost basis in the preferred currency when the record was created. Stored
   * separately so foreign-currency and gold holdings can show a real gain or
   * loss instead of comparing a value with itself.
   */
  originalBaseValueMinor?: number;
  originalBaseCurrency?: CurrencyCode;
  /** Bank, wallet, safe, or any other free-text location. */
  place?: string;
  notes?: string;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export interface DuePayment {
  id: string;
  amountMinor: number;
  paidAt: number;
  note?: string;
  createdAt: number;
}

/** Money owed by or to the household. Payments are nested so edits stay atomic. */
export interface Due {
  id: string;
  householdId: string;
  type: DueType;
  /** Free-text person or entity name. */
  person: string;
  /** Original amount due, in the app currency at the time it was recorded. */
  amountMinor: number;
  description?: string;
  /** Optional `YYYY-MM-DD` deadline. */
  dueDate?: string;
  category: DueCategory;
  notes?: string;
  payments: DuePayment[];
  createdBy: string;
  updatedBy: string;
  createdAt: number;
  updatedAt: number;
}

export interface ActivityLog {
  id: string;
  householdId: string;
  action: ActivityAction;
  entityType: string;
  entityId: string;
  performedBy: string;
  createdAt: number;
  metadata: Record<string, string | number | boolean | null>;
}

export interface AppSettings {
  theme: ThemePreference;
  currency: CurrencyCode;
  language: Language;
  /** Privacy mode for the dashboard: hides monetary values on the home screen. */
  hideAmounts: boolean;
  /** Whether the savings screens may fetch USD and gold rates from public APIs. */
  liveRates: boolean;
  /** Ask for the device's own fingerprint, face or passcode before the app opens. */
  appLock: boolean;
  /** Schedule local reminders for dues, shopping days and the Zakat Hawl. */
  reminders: boolean;
  /** Home dashboard: the savings total card. */
  homeShowSavings: boolean;
  /** Home dashboard: the current Zakat card. */
  homeShowZakat: boolean;
  /** Home dashboard: the six-month spending chart. */
  homeShowTrend: boolean;
  /** Home dashboard: this month's spending per category. */
  homeShowCategory: boolean;
  /** Home dashboard: upcoming unpaid dues. */
  homeShowDues: boolean;
}

export interface Session {
  uid: string;
  displayName: string;
  role: UserRole;
  householdId: string | null;
  householdName: string | null;
}
