import { getStrings } from '@/localization';
import type { ActivityLog } from '@/types';
import { activityLabel } from '@/utils/activity';

function entry(overrides: Partial<ActivityLog> = {}): ActivityLog {
  return {
    id: 'activity-1',
    householdId: 'local-household',
    action: 'list_created',
    entityType: 'shoppingList',
    entityId: 'list-1',
    performedBy: 'local-user',
    createdAt: 1,
    metadata: {},
    ...overrides,
  };
}

describe('activityLabel', () => {
  it('translates stored enum actions instead of showing their raw value', () => {
    const t = getStrings('en');
    expect(activityLabel(entry(), t)).toBe('Created list');
    expect(activityLabel(entry({ action: 'item_added' }), t)).toBe('Added item');
  });

  it('appends the entity name recorded in metadata', () => {
    const t = getStrings('en');
    expect(activityLabel(entry({ metadata: { name: 'Weekly groceries' } }), t)).toBe(
      'Created list · Weekly groceries',
    );
  });

  it('uses the Arabic dictionary when the UI language is Arabic', () => {
    const t = getStrings('ar');
    expect(activityLabel(entry({ action: 'purchase_finalized' }), t)).toBe('أكّد عملية شراء');
  });

  it('ignores empty or non-string names', () => {
    const t = getStrings('en');
    expect(activityLabel(entry({ metadata: { name: '' } }), t)).toBe('Created list');
    expect(activityLabel(entry({ metadata: { name: 2 } }), t)).toBe('Created list');
  });
});
