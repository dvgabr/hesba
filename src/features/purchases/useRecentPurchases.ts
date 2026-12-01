import { useEffect, useState } from 'react';

import type { Purchase } from '@/types';
import { watchRecentPurchases } from './repository';

interface RecentPurchaseState {
  key: string;
  purchases: Purchase[];
  loading: boolean;
}

export function useRecentPurchases(householdId: string | null, max = 5) {
  const key = `${householdId ?? 'none'}:${max}`;
  const [state, setState] = useState<RecentPurchaseState>({
    key,
    purchases: [],
    loading: Boolean(householdId),
  });

  useEffect(() => {
    if (!householdId) return undefined;
    return watchRecentPurchases(householdId, max, (purchases) => {
      setState({ key, purchases, loading: false });
    });
  }, [householdId, max, key]);

  return state.key === key
    ? state
    : { key, purchases: [] as Purchase[], loading: Boolean(householdId) };
}
