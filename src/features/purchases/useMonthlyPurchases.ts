import { useEffect, useState } from 'react';

import type { Purchase } from '@/types';
import { monthRange } from '@/utils/dates';
import { watchPurchasesInRange } from './repository';

interface PurchaseState {
  key: string;
  purchases: Purchase[];
  loading: boolean;
}

export function useMonthlyPurchases(householdId: string | null, year: number, month: number) {
  const key = `${householdId ?? 'none'}:${year}:${month}`;
  const [state, setState] = useState<PurchaseState>({
    key,
    purchases: [],
    loading: Boolean(householdId),
  });

  useEffect(() => {
    if (!householdId) return undefined;
    const { start, end } = monthRange(year, month);
    return watchPurchasesInRange(householdId, start, end, (value) => {
      setState({ key, purchases: value, loading: false });
    });
  }, [householdId, year, month, key]);

  const current = state.key === key
    ? state
    : { key, purchases: [] as Purchase[], loading: Boolean(householdId) };

  return { purchases: current.purchases, loading: current.loading };
}
