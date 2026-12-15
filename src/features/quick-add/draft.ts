import { QUANTITY_UNITS, type QuantityUnit, type ShoppingList } from '@/types';

/**
 * The quick add screen's own vocabulary: which lists accept new items, the
 * units its editor can round-trip, the shape of a structured draft and what a
 * successful submit wrote. It lives beside the screen instead of inside it so
 * the view file holds the flow and not the definitions.
 */

export function isEditable(list: ShoppingList): boolean {
  return list.status === 'active' || list.status === 'draft';
}

/**
 * Units the preview editor can offer. `other` needs a free-text unit that the
 * canonical quick-add line cannot round-trip, so it stays out of quick add.
 */
export const EDITABLE_UNITS: readonly QuantityUnit[] = QUANTITY_UNITS.filter(
  (unit) => unit !== 'other',
);

export type QuickAddMode = 'natural' | 'structured';

/**
 * How long the field waits before it re-parses. Short enough to feel live,
 * long enough that a fast typist is not parsed on every keystroke.
 */
export const PARSE_DEBOUNCE_MS = 180;

/** What the last successful submit wrote, so it can be taken back in one tap. */
export interface SavedBatch {
  listId: string;
  count: number;
  itemIds: string[];
  productIds: string[];
  categoryIds: string[];
}

export interface QuickAddDraftState {
  name: string;
  note: string;
  quantity: string;
  unit: QuantityUnit;
  price: string;
  categoryName: string;
}

export type StructuredDraftState = QuickAddDraftState;

export const EMPTY_STRUCTURED_DRAFT: StructuredDraftState = {
  name: '',
  note: '',
  quantity: '1',
  unit: 'piece',
  price: '',
  categoryName: '',
};

export interface QuickAddViewProps {
  /**
   * Opened from a list's detail screen: the list is fixed and the header
   * returns there. The tab entry opens without one and lets the user choose.
   */
  fixedList?: boolean;
}
