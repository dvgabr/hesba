import { useMemo } from 'react';

import { useLocalQuery } from '@/hooks/useLocalQuery';
import { usePreferencesStore } from '@/store/preferences';
import { createDefaultZakatState, todayIso } from './calculations';
import { selectZakat } from './repository';
import { buildZakatDashboard } from './view';

/**
 * The Zakat document is one row in the shared local store. Selector caching
 * means editing a shopping list does not re-render a Zakat screen.
 *
 * The app currency is part of the query key: while the feature has no records
 * the profile follows the Settings currency, and changing that currency must
 * not leave a cached Zakat snapshot showing the old one.
 */
export function useZakat() {
  const currency = usePreferencesStore((state) => state.currency);
  const { data, loading } = useLocalQuery(
    `zakat/state|${currency}`,
    (state) => selectZakat(state, currency),
    ['zakat'],
  );
  const state = data ?? createDefaultZakatState(undefined, currency);
  return { state, loading };
}

export function useZakatDashboard(today: string = todayIso()) {
  const { state, loading } = useZakat();
  const dashboard = useMemo(() => buildZakatDashboard(state, today), [state, today]);
  return { state, dashboard, loading };
}
