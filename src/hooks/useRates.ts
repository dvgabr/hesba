import { useCallback, useEffect, useSyncExternalStore } from 'react';

import {
  ensureRates,
  getRatesSnapshot,
  refreshRates,
  subscribeRates,
} from '@/services/remote/rates';

/**
 * Gold and currency rates shared by the savings screens. Mounting the hook
 * triggers a cache read and refreshes only when the 30-minute window expired.
 */
export function useRates() {
  const snapshot = useSyncExternalStore(subscribeRates, getRatesSnapshot, getRatesSnapshot);

  useEffect(() => {
    void ensureRates();
  }, []);

  const refresh = useCallback(() => {
    void refreshRates(true);
  }, []);

  return {
    rates: snapshot.rates,
    loading: snapshot.status === 'loading',
    error: snapshot.error,
    refresh,
  };
}
