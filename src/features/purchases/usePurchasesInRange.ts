import { useEffect, useState } from 'react';

import type { Purchase } from '@/types';
import { friendlyError } from '@/services/errors';
import { watchPurchasesInRange } from './repository';

interface PurchasesInRangeState {
  key: string;
  purchases: Purchase[];
  loading: boolean;
  error: string | null;
}

export function usePurchasesInRange(householdId: string | null, start: number, end: number) {
  const key = `${householdId ?? 'none'}:${start}:${end}`;
  const [state, setState] = useState<PurchasesInRangeState>({
    key,
    purchases: [],
    loading: Boolean(householdId),
    error: null,
  });

  useEffect(() => {
    if (!householdId) return undefined;
    return watchPurchasesInRange(
      householdId,
      start,
      end,
      (purchases) => setState({ key, purchases, loading: false, error: null }),
      (error) => setState({
        key,
        purchases: [],
        loading: false,
        error: friendlyError(error, 'Unable to load expenses'),
      }),
    );
  }, [householdId, start, end, key]);

  return state.key === key
    ? state
    : { key, purchases: [] as Purchase[], loading: Boolean(householdId), error: null };
}
