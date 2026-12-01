/**
 * Deterministic purchase document ID for an intent.
 *
 * Keying on the shopping-list item means a retry with a new intent ID can never
 * create a second purchase or expense for the same item.
 */
export function purchaseDocumentId(itemId: string | undefined, intentId: string): string {
  return itemId ? `item_${itemId}` : intentId;
}
