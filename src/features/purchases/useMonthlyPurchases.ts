import type { Purchase } from '@/types';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { monthRange } from '@/utils/dates';
import { selectPurchasesInRange } from './repository';

const EMPTY: Purchase[] = [];

export function useMonthlyPurchases(householdId: string | null, year: number, month: number) {
  const { start, end } = monthRange(year, month);
  const key = `purchases:${start}:${end}`;
  const { data, loading } = useLocalQuery(key, (store) => selectPurchasesInRange(store, start, end), ['purchases']);

  if (!householdId) return { purchases: EMPTY, loading: false };
  return { purchases: data ?? EMPTY, loading };
}
