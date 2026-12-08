import type { Purchase } from '@/types';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { selectAllPurchases } from './repository';

const EMPTY: Purchase[] = [];

/** Live purchase history used by month-driven reports. */
export function useAllPurchases(householdId: string | null) {
  const { data, loading } = useLocalQuery('purchases:all', selectAllPurchases, ['purchases']);

  if (!householdId) return { purchases: EMPTY, loading: false, error: null as string | null };
  return { purchases: data ?? EMPTY, loading, error: null as string | null };
}
