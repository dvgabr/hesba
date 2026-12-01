import { useEffect, useState } from 'react';

import type { Purchase } from '@/types';
import { friendlyError } from '@/services/errors';
import { watchProductPurchases } from './repository';

interface ProductPurchaseState {
  key: string;
  purchases: Purchase[];
  loading: boolean;
  error: string | null;
}

export function useProductPurchases(householdId: string | null, productId: string | null) {
  const key = `${householdId ?? 'none'}:${productId ?? 'none'}`;
  const [state, setState] = useState<ProductPurchaseState>({
    key,
    purchases: [],
    loading: Boolean(householdId && productId),
    error: null,
  });

  useEffect(() => {
    if (!householdId || !productId) return undefined;
    return watchProductPurchases(
      householdId,
      productId,
      (purchases) => setState({ key, purchases, loading: false, error: null }),
      (error) => setState({
        key,
        purchases: [],
        loading: false,
        error: friendlyError(error, 'Unable to load price history'),
      }),
    );
  }, [householdId, productId, key]);

  return state.key === key
    ? state
    : {
        key,
        purchases: [] as Purchase[],
        loading: Boolean(householdId && productId),
        error: null,
      };
}
