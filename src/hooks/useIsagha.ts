import { useCallback, useEffect, useSyncExternalStore } from 'react';

import {
  ensureIsagha,
  getIsaghaState,
  refreshIsagha,
  subscribeIsagha,
} from '@/services/remote/isagha';
import { usePreferencesStore } from '@/store/preferences';

/**
 * iSagha gold prices shared by the savings screens. Mounting the hook triggers
 * a cache read and refreshes only when the 10-minute window expired, and only
 * when the user enabled live rates.
 */
export function useIsagha() {
  const snapshot = useSyncExternalStore(subscribeIsagha, getIsaghaState, getIsaghaState);
  const liveRates = usePreferencesStore((state) => state.liveRates);

  useEffect(() => {
    if (!liveRates) return;
    void ensureIsagha();
  }, [liveRates]);

  const refresh = useCallback(() => {
    // Pressing refresh must not override the user's privacy choice.
    if (!liveRates) return;
    void refreshIsagha(true);
  }, [liveRates]);

  return {
    prices: snapshot.prices,
    loading: snapshot.status === 'loading',
    error: snapshot.error,
    /** Live rates are disabled in settings: no request is made. */
    enabled: liveRates,
    refresh,
  };
}
