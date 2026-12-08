import type { ListStatus, ShoppingList } from '@/types';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { selectShoppingLists } from './repository';

const EMPTY: ShoppingList[] = [];

export function useShoppingLists(householdId: string | null, status?: ListStatus) {
  const key = `shoppingLists:${status ?? 'all'}`;
  const { data, loading } = useLocalQuery(key, (store) => selectShoppingLists(store, status), ['shoppingLists']);

  if (!householdId) return { lists: EMPTY, loading: false, error: null as string | null };
  return { lists: data ?? EMPTY, loading, error: null as string | null };
}
