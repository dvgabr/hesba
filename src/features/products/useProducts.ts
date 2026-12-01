import { useEffect, useState } from 'react';

import type { Product } from '@/types';
import { friendlyError } from '@/services/errors';
import { watchProducts } from './repository';

interface ProductState {
  key: string;
  products: Product[];
  loading: boolean;
  error: string | null;
}

export function useProducts(householdId: string | null) {
  const key = householdId ?? 'none';
  const [state, setState] = useState<ProductState>({
    key,
    products: [],
    loading: Boolean(householdId),
    error: null,
  });

  useEffect(() => {
    if (!householdId) return undefined;
    return watchProducts(
      householdId,
      (products) => setState({ key: householdId, products, loading: false, error: null }),
      (error) => setState({
        key: householdId,
        products: [],
        loading: false,
        error: friendlyError(error, 'Unable to load products'),
      }),
    );
  }, [householdId]);

  return state.key === key
    ? state
    : { key, products: [] as Product[], loading: Boolean(householdId), error: null };
}
