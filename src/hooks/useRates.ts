import { useCallback, useEffect, useSyncExternalStore } from 'react';

import {
  ensureRates,
  getRatesSnapshot,
  refreshRates,
  subscribeRates,
} from '@/services/remote/rates';
import { usePreferencesStore } from '@/store/preferences';

/**
 * Gold and currency rates shared by the savings screens. Mounting the hook
 * triggers a cache read and refreshes only when the 30-minute window expired.
 */
export function useRates() {
  const snapshot = useSyncExternalStore(subscribeRates, getRatesSnapshot, getRatesSnapshot);
  const liveRates = usePreferencesStore((state) => state.liveRates);

  // Two third-party requests on every cold start, before the user did anything,
  // while the privacy screen calls the rates optional. Now they are a setting.
  useEffect(() => {
    if (!liveRates) return;
    void ensureRates();
  }, [liveRates]);

  const refresh = useCallback(() => {
    // Pressing refresh must not override the user's privacy choice.
    if (!liveRates) return;
    void refreshRates(true);
  }, [liveRates]);

  return {
    rates: snapshot.rates,
    loading: snapshot.status === 'loading',
    error: snapshot.error,
    enabled: liveRates,
    refresh,
  };
}
