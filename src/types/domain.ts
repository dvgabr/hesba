/**
 * Domain types shared by UI, services and tests.
 * Timestamps are epoch milliseconds. Money is stored as an integer number of
 * minor units (piasters for EGP).
 */

export const USER_ROLES = ['admin', 'member'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const LIST_STATUSES = ['draft', 'active', 'completed', 'archived'] as const;
export type ListStatus = (typeof LIST_STATUSES)[number];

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

export const LANGUAGES = ['en', 'ar'] as const;
export type Language = (typeof LANGUAGES)[number];

export const CURRENCIES = ['EGP', 'USD'] as const;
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
  status: ItemStatus;
  addedBy: string;
  addedAt: number;
  updatedAt: number;
  updatedBy: string;
  purchaseId?: string;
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
  name: string;
  /** Arabic display name for default categories; user categories fall back to `name`. */
  nameAr?: string;
  icon: string;
  color: string;
  isActive: boolean;
  isDefault: boolean;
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
  status: PurchaseIntentStatus;
  requestedBy: string;
  createdAt: number;
  processedAt?: number;
  purchaseId?: string;
  error?: string;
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
}

export interface Session {
  uid: string;
  displayName: string;
  role: UserRole;
  householdId: string | null;
  householdName: string | null;
}
