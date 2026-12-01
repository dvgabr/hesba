import { purchaseDocumentId } from '../idempotency';

describe('purchase idempotency key', () => {
  it('derives one purchase per shopping-list item', () => {
    expect(purchaseDocumentId('item-42', 'intent-a')).toBe('item_item-42');
    expect(purchaseDocumentId('item-42', 'intent-b')).toBe('item_item-42');
  });

  it('falls back to the intent ID when no item is supplied', () => {
    expect(purchaseDocumentId(undefined, 'intent-a')).toBe('intent-a');
    expect(purchaseDocumentId('', 'intent-a')).toBe('intent-a');
  });
});
