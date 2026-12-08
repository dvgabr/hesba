import type { Purchase } from '@/types';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { selectPurchaseForItem } from './repository';

/** Loads the single finalized purchase produced by a shopping-list item. */
export function useItemPurchase(householdId: string | null, itemId: string | null) {
  const key = `purchase:item:${itemId ?? 'none'}`;
  const { data, loading } = useLocalQuery(key, (store) => selectPurchaseForItem(store, itemId ?? ''), ['purchases']);

  if (!householdId || !itemId) {
    return { purchase: null as Purchase | null, loading: false, error: null as string | null };
  }
  return { purchase: data ?? null, loading, error: null as string | null };
}
