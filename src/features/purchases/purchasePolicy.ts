import type { ItemStatus, ListStatus, UserRole } from '@/types';
import { AppError } from '@/services/errors';

/**
 * Local purchase policy. The single-device session is an implicit local admin,
 * so this guard protects the workflow without relying on a remote role claim.
 */
export function canFinalizePurchase(
  role: UserRole | null,
  listStatus: ListStatus,
  itemStatus: ItemStatus,
): boolean {
  return role === 'admin'
    && (listStatus === 'draft' || listStatus === 'active')
    && itemStatus === 'pending';
}

/** A finalized purchase can be corrected while its list is still unlocked. */
export function canEditPurchase(
  role: UserRole | null,
  listStatus: ListStatus,
  itemStatus: ItemStatus,
): boolean {
  return role === 'admin'
    && (listStatus === 'draft' || listStatus === 'active')
    && (itemStatus === 'purchased' || itemStatus === 'partially_purchased');
}

/**
 * A confirmed item can be undone while its list is unlocked. This covers a
 * purchase and a "not available" mark; a locked list has to be reopened first.
 */
export function canUndoPurchase(
  role: UserRole | null,
  listStatus: ListStatus,
  itemStatus: ItemStatus,
): boolean {
  return role === 'admin'
    && (listStatus === 'draft' || listStatus === 'active')
    && (itemStatus === 'purchased' || itemStatus === 'partially_purchased' || itemStatus === 'unavailable');
}

export function assertCanFinalizePurchase(
  role: UserRole | null,
  listStatus: ListStatus,
  itemStatus: ItemStatus,
): void {
  if (role !== 'admin') {
    throw new AppError('purchase/admin-required', 'Only an admin can finalize a purchase.');
  }
  if (listStatus !== 'draft' && listStatus !== 'active') {
    throw new AppError('purchase/list-locked', 'This list is locked. Reopen it before finalizing.');
  }
  if (itemStatus !== 'pending') {
    throw new AppError('purchase/item-locked', 'This product has already been finalized.');
  }
}
