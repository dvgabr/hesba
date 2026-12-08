import type { PurchaseIntent } from '@/types';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { selectPurchaseIntentsForItem } from './repository';

const EMPTY: PurchaseIntent[] = [];

export function usePurchaseIntents(householdId: string | null, itemId: string | null) {
  const key = `purchaseIntents:${itemId ?? 'none'}`;
  const { data, loading } = useLocalQuery(
    key,
    (store) => selectPurchaseIntentsForItem(store, itemId ?? ''),
    ['purchaseIntents'],
  );

  if (!householdId || !itemId) {
    return { intents: EMPTY, loading: false, error: null as string | null };
  }
  return { intents: data ?? EMPTY, loading, error: null as string | null };
}
