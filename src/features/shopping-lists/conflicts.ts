import type { ItemStatus, ListStatus } from '@/types';
import { AppError } from '@/services/errors';

/**
 * Client-side guards mirror the Firestore rules. They give immediate feedback
 * and prevent stale UI state from issuing writes that would be rejected.
 * The server rules remain the source of truth for authorization.
 */
export function isListEditable(status: ListStatus): boolean {
  return status === 'draft' || status === 'active';
}

export function assertListEditable(status: ListStatus): void {
  if (!isListEditable(status)) {
    throw new AppError('list/locked', 'This list is locked. Reopen it before making changes.');
  }
}

export function isItemEditable(status: ItemStatus): boolean {
  return status === 'pending';
}

export function assertItemEditable(status: ItemStatus): void {
  if (!isItemEditable(status)) {
    throw new AppError('item/locked', 'This product is no longer pending and cannot be changed.');
  }
}
