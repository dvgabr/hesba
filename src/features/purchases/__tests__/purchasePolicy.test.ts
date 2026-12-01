import { assertCanFinalizePurchase, canFinalizePurchase } from '../purchasePolicy';

describe('purchase policy', () => {
  it('allows only admins on pending items in unlocked lists', () => {
    expect(canFinalizePurchase('admin', 'active', 'pending')).toBe(true);
    expect(canFinalizePurchase('admin', 'draft', 'pending')).toBe(true);
    expect(canFinalizePurchase('member', 'active', 'pending')).toBe(false);
    expect(canFinalizePurchase('admin', 'completed', 'pending')).toBe(false);
    expect(canFinalizePurchase('admin', 'active', 'purchased')).toBe(false);
  });

  it('reports why a purchase cannot be finalized', () => {
    expect(() => assertCanFinalizePurchase('member', 'active', 'pending')).toThrow(/admin/i);
    expect(() => assertCanFinalizePurchase('admin', 'archived', 'pending')).toThrow(/locked/i);
    expect(() => assertCanFinalizePurchase('admin', 'active', 'unavailable')).toThrow(/already/i);
    expect(() => assertCanFinalizePurchase('admin', 'active', 'pending')).not.toThrow();
  });
});
