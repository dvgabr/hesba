import { useEffect, useState } from 'react';

import type { PurchaseIntent } from '@/types';
import { friendlyError } from '@/services/errors';
import { watchPurchaseIntentsForItem } from './repository';

interface PurchaseIntentState {
  key: string;
  intents: PurchaseIntent[];
  loading: boolean;
  error: string | null;
}

export function usePurchaseIntents(householdId: string | null, itemId: string | null) {
  const key = `${householdId ?? 'none'}:${itemId ?? 'none'}`;
  const [state, setState] = useState<PurchaseIntentState>({
    key,
    intents: [],
    loading: Boolean(householdId && itemId),
    error: null,
  });

  useEffect(() => {
    if (!householdId || !itemId) return undefined;
    return watchPurchaseIntentsForItem(
      householdId,
      itemId,
      (intents) => setState({ key, intents, loading: false, error: null }),
      (error) => setState({
        key,
        intents: [],
        loading: false,
        error: friendlyError(error, 'Unable to load purchase status'),
      }),
    );
  }, [householdId, itemId, key]);

  return state.key === key
    ? state
    : {
        key,
        intents: [] as PurchaseIntent[],
        loading: Boolean(householdId && itemId),
        error: null,
      };
}
