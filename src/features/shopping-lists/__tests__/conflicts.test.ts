import { assertItemEditable, assertListEditable, isItemEditable, isListEditable } from '../conflicts';

describe('shopping list conflict guards', () => {
  it('only allows draft and active lists to be edited', () => {
    expect(isListEditable('draft')).toBe(true);
    expect(isListEditable('active')).toBe(true);
    expect(isListEditable('completed')).toBe(false);
    expect(isListEditable('archived')).toBe(false);
    expect(() => assertListEditable('completed')).toThrow('locked');
  });

  it('locks any item that has left the pending state', () => {
    expect(isItemEditable('pending')).toBe(true);
    expect(isItemEditable('partially_purchased')).toBe(false);
    expect(isItemEditable('purchased')).toBe(false);
    expect(isItemEditable('unavailable')).toBe(false);
    expect(() => assertItemEditable('purchased')).toThrow('no longer pending');
  });
});
