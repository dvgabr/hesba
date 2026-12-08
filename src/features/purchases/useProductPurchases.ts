import type { Purchase } from '@/types';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { selectProductPurchases } from './repository';

const EMPTY: Purchase[] = [];

export function useProductPurchases(householdId: string | null, productId: string | null) {
  const key = `purchases:product:${productId ?? 'none'}`;
  const { data, loading } = useLocalQuery(key, (store) => selectProductPurchases(store, productId ?? ''), ['purchases']);

  if (!householdId || !productId) {
    return { purchases: EMPTY, loading: false, error: null as string | null };
  }
  return { purchases: data ?? EMPTY, loading, error: null as string | null };
}
