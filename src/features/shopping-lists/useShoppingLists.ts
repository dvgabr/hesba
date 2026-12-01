import { useEffect, useState } from 'react';

import type { ListStatus, ShoppingList } from '@/types';
import { friendlyError } from '@/services/errors';
import { watchShoppingLists } from './repository';

interface ShoppingListState {
  key: string;
  lists: ShoppingList[];
  loading: boolean;
  error: string | null;
}

export function useShoppingLists(householdId: string | null, status?: ListStatus) {
  const key = `${householdId ?? 'none'}:${status ?? 'all'}`;
  const [state, setState] = useState<ShoppingListState>({
    key,
    lists: [],
    loading: Boolean(householdId),
    error: null,
  });

  useEffect(() => {
    if (!householdId) return undefined;
    return watchShoppingLists(
      householdId,
      (lists) => setState({ key, lists, loading: false, error: null }),
      status,
      (error) => setState({ key, lists: [], loading: false, error: friendlyError(error, 'Unable to load lists') }),
    );
  }, [householdId, status, key]);

  const current = state.key === key
    ? state
    : { key, lists: [] as ShoppingList[], loading: Boolean(householdId), error: null };

  return current;
}
