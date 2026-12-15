import { addMonthsIso, dueTemplates, nextTemplateDate, templateItemsFrom } from '@/utils/listTemplates';
import type { ShoppingList, ShoppingListItem } from '@/types';

const template = (over: Partial<ShoppingList>): ShoppingList => ({
  id: 't1',
  householdId: 'local-household',
  name: 'Weekly groceries',
  status: 'draft',
  createdBy: 'local-user',
  createdAt: 0,
  updatedAt: 0,
  updatedBy: 'local-user',
  itemCount: 0,
  purchasedCount: 0,
  estimatedTotalMinor: 0,
  actualTotalMinor: 0,
  isTemplate: true,
  ...over,
});

const item = (over: Partial<ShoppingListItem>): ShoppingListItem => ({
  id: 'i1',
  householdId: 'local-household',
  listId: 'l1',
  productNameSnapshot: 'Milk',
  quantity: 2,
  unit: 'L',
  categoryId: 'food',
  status: 'pending',
  addedBy: 'local-user',
  addedAt: 0,
  updatedAt: 0,
  updatedBy: 'local-user',
  ...over,
});

describe('list templates', () => {
  it('schedules the next copy for a weekly or monthly template', () => {
    expect(nextTemplateDate('weekly', '2026-03-02')).toBe('2026-03-09');
    expect(nextTemplateDate('monthly', '2026-03-02')).toBe('2026-04-02');
    expect(nextTemplateDate('manual', '2026-03-02')).toBeUndefined();
  });

  it('keeps the day inside a shorter month', () => {
    expect(addMonthsIso('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsIso('2026-12-15', 1)).toBe('2027-01-15');
  });

  it('finds the templates whose next copy is due', () => {
    const lists = [
      template({ id: 'due', templateRepeat: 'weekly', templateNextDate: '2026-03-01' }),
      template({ id: 'later', templateRepeat: 'weekly', templateNextDate: '2026-03-08' }),
      template({ id: 'manual', templateRepeat: 'manual' }),
      template({ id: 'not-a-template', isTemplate: false, templateNextDate: '2026-03-01' }),
    ];
    expect(dueTemplates(lists, '2026-03-01').map((list) => list.id)).toEqual(['due']);
  });

  it('keeps names, amounts and units in the blueprint', () => {
    const blueprint = templateItemsFrom([
      item({}),
      item({ id: 'i2', productNameSnapshot: 'Rice', quantity: 5, unit: 'kg', categoryId: 'pantry' }),
    ]);
    expect(blueprint).toEqual([
      { productName: 'Milk', quantity: 2, unit: 'L', categoryId: 'food' },
      { productName: 'Rice', quantity: 5, unit: 'kg', categoryId: 'pantry' },
    ]);
  });
});
