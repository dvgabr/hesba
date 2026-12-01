import { canArchiveList, canDeleteList, canEditList, isNewerWrite, purchaseOperationId } from '../conflict';

describe('conflict and permission rules', () => {
  it('breaks timestamp ties deterministically', () => {
    const current = { updatedAt: 100, updatedBy: 'a' };
    expect(isNewerWrite({ updatedAt: 101, updatedBy: 'a' }, current)).toBe(true);
    expect(isNewerWrite({ updatedAt: 100, updatedBy: 'b' }, current)).toBe(true);
    expect(isNewerWrite({ updatedAt: 99, updatedBy: 'z' }, current)).toBe(false);
  });

  it('applies list status rules', () => {
    const ownDraft = { status: 'draft' as const, createdBy: 'u1' };
    expect(canEditList('member', ownDraft, 'u1')).toBe(true);
    expect(canDeleteList('member', ownDraft, 'u2')).toBe(false);
    expect(canEditList('member', { status: 'completed', createdBy: 'u1' }, 'u1')).toBe(false);
    expect(canArchiveList('admin', { status: 'active' })).toBe(true);
    expect(canArchiveList('member', { status: 'active' })).toBe(false);
  });

  it('builds deterministic idempotency keys', () => {
    expect(purchaseOperationId('intent-1')).toBe('purchase:intent-1');
  });
});
