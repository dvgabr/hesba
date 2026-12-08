import { useMemo } from 'react';

import type { ShoppingList, ShoppingListItem } from '@/types';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { selectListDetail } from './repository';

const EMPTY_ITEMS: ShoppingListItem[] = [];

/** One subscription and one pass over the store for the list and its items. */
export function useListDetails(householdId: string | null, listId: string | null) {
  const key = `listDetail:${listId ?? 'none'}`;
  const { data, loading } = useLocalQuery(
    key,
    (store) => selectListDetail(store, listId ?? ''),
    ['shoppingLists', 'items'],
  );

  const list: ShoppingList | null = data?.list ?? null;
  const items = data?.items ?? EMPTY_ITEMS;

  return useMemo(
    () => ({
      list,
      items,
      loading: Boolean(householdId && listId) && loading,
      error: null as string | null,
    }),
    [householdId, items, list, listId, loading],
  );
}
