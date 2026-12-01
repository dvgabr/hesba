import { useEffect, useState } from 'react';

import type { Purchase } from '@/types';
import { friendlyError } from '@/services/errors';
import { watchAllPurchases } from './repository';

interface PurchaseState {
  key: string;
  purchases: Purchase[];
  loading: boolean;
  error: string | null;
}

/** Live purchase history used by month-driven reports. */
export function useAllPurchases(householdId: string | null) {
  const key = householdId ?? 'none';
  const [state, setState] = useState<PurchaseState>({
    key,
    purchases: [],
    loading: Boolean(householdId),
    error: null,
  });

  useEffect(() => {
    if (!householdId) return undefined;
    return watchAllPurchases(
      householdId,
      (purchases) => setState({ key, purchases, loading: false, error: null }),
      (error) => setState({
        key,
        purchases: [],
        loading: false,
        error: friendlyError(error, 'Unable to load purchases'),
      }),
    );
  }, [householdId, key]);

  return state.key === key
    ? state
    : { key, purchases: [] as Purchase[], loading: Boolean(householdId), error: null };
}
