import type { Purchase } from '@/types';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { selectRecentPurchases } from './repository';

const EMPTY: Purchase[] = [];

export function useRecentPurchases(householdId: string | null, max = 5) {
  const key = `purchases:recent:${max}`;
  const { data, loading } = useLocalQuery(key, (store) => selectRecentPurchases(store, max), ['purchases']);

  if (!householdId) return { purchases: EMPTY, loading: false };
  return { purchases: data ?? EMPTY, loading };
}
