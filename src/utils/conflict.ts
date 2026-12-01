import type { ListStatus, UserRole } from '@/types';

export interface VersionedWrite {
  updatedAt: number;
  updatedBy: string;
}

/**
 * Last-write-wins tie-breaker used for document-level metadata conflicts.
 * Server timestamps are authoritative; the UID tie-breaker only resolves equal
 * millisecond writes deterministically across devices.
 */
export function isNewerWrite(incoming: VersionedWrite, current: VersionedWrite): boolean {
  if (incoming.updatedAt !== current.updatedAt) return incoming.updatedAt > current.updatedAt;
  return incoming.updatedBy > current.updatedBy;
}

export function mergeLastWriteWins<T extends VersionedWrite>(current: T, incoming: T): T {
  return isNewerWrite(incoming, current) ? incoming : current;
}

export function canManageCategories(role: UserRole): boolean {
  return role === 'admin';
}

export function canFinalizePurchase(role: UserRole): boolean {
  return role === 'admin';
}

export function canEditList(
  role: UserRole,
  list: { status: ListStatus; createdBy: string },
  uid: string,
): boolean {
  if (list.status === 'archived' || list.status === 'completed') return false;
  return role === 'admin' || list.createdBy === uid;
}

export function canDeleteList(
  role: UserRole,
  list: { status: ListStatus; createdBy: string },
  uid: string,
): boolean {
  if (list.status !== 'draft') return false;
  return role === 'admin' || list.createdBy === uid;
}

export function canArchiveList(
  role: UserRole,
  list: { status: ListStatus },
): boolean {
  return role === 'admin' && list.status !== 'archived';
}

/** Stable idempotency key for a local purchase attempt. */
export function purchaseOperationId(intentId: string): string {
  return `purchase:${intentId}`;
}
