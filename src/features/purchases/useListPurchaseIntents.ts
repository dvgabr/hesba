import type { PurchaseIntent } from '@/types';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { selectListPurchaseIntents } from './repository';

const EMPTY: PurchaseIntent[] = [];

/**
 * Every purchase attempt recorded for a shopping list, newest first.
 *
 * A finalized purchase lives in `purchases`; an "unavailable" attempt has a
 * purchase intent only, and its note (text or pictures) is kept there so the
 * list can still show why the item was not bought.
 */
export function useListPurchaseIntents(listId: string | null) {
  const key = `purchaseIntents:list:${listId ?? 'none'}`;
  const { data } = useLocalQuery(
    key,
    (store) => selectListPurchaseIntents(store, listId ?? ''),
    ['purchaseIntents'],
  );
  return { intents: listId ? data ?? EMPTY : EMPTY };
}
