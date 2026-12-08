import type { Purchase } from '@/types';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { selectPurchasesInRange } from './repository';

const EMPTY: Purchase[] = [];

export function usePurchasesInRange(householdId: string | null, start: number, end: number) {
  const key = `purchases:${start}:${end}`;
  const { data, loading } = useLocalQuery(key, (store) => selectPurchasesInRange(store, start, end), ['purchases']);

  if (!householdId) return { purchases: EMPTY, loading: false, error: null as string | null };
  return { purchases: data ?? EMPTY, loading, error: null as string | null };
}
