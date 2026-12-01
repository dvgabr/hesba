import { useEffect, useState } from 'react';

import type { ShoppingList, ShoppingListItem } from '@/types';
import { friendlyError } from '@/services/errors';
import { watchListItems, watchShoppingList } from './repository';

interface ListDetailState {
  key: string;
  list: ShoppingList | null;
  items: ShoppingListItem[];
  loading: boolean;
  error: string | null;
}

export function useListDetails(householdId: string | null, listId: string | null) {
  const key = `${householdId ?? 'none'}:${listId ?? 'none'}`;
  const [state, setState] = useState<ListDetailState>({
    key,
    list: null,
    items: [],
    loading: Boolean(householdId && listId),
    error: null,
  });

  useEffect(() => {
    if (!householdId || !listId) return undefined;

    let list: ShoppingList | null = null;
    let items: ShoppingListItem[] = [];
    const publish = () => setState({ key, list, items, loading: false, error: null });
    const onError = (error: unknown) =>
      setState({
        key,
        list,
        items,
        loading: false,
        error: friendlyError(error, 'Unable to load this list'),
      });

    const unsubscribeList = watchShoppingList(householdId, listId, (value) => {
      list = value;
      publish();
    }, onError);
    const unsubscribeItems = watchListItems(householdId, listId, (value) => {
      items = value;
      publish();
    }, onError);

    return () => {
      unsubscribeList();
      unsubscribeItems();
    };
  }, [householdId, listId, key]);

  const current = state.key === key
    ? state
    : { key, list: null, items: [] as ShoppingListItem[], loading: Boolean(householdId && listId), error: null };

  return current;
}
