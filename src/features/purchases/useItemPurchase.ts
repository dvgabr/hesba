import { useEffect, useState } from 'react';

import type { Purchase } from '@/types';
import { friendlyError } from '@/services/errors';
import { watchPurchaseForItem } from './repository';

interface ItemPurchaseState {
  key: string;
  purchase: Purchase | null;
  loading: boolean;
  error: string | null;
}

/** Loads the single finalized purchase produced by a shopping-list item. */
export function useItemPurchase(householdId: string | null, itemId: string | null) {
  const key = `${householdId ?? 'none'}:${itemId ?? 'none'}`;
  const [state, setState] = useState<ItemPurchaseState>({
    key,
    purchase: null,
    loading: Boolean(householdId && itemId),
    error: null,
  });

  useEffect(() => {
    if (!householdId || !itemId) return undefined;
    return watchPurchaseForItem(
      householdId,
      itemId,
      (purchase) => setState({ key, purchase, loading: false, error: null }),
      (error) => setState({
        key,
        purchase: null,
        loading: false,
        error: friendlyError(error, 'Unable to load this purchase'),
      }),
    );
  }, [householdId, itemId, key]);

  return state.key === key
    ? state
    : { key, purchase: null, loading: Boolean(householdId && itemId), error: null };
}
