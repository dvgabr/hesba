import { useEffect, useState } from 'react';

import type { ActivityLog } from '@/types';
import { watchRecentActivity } from './repository';

interface ActivityState {
  key: string;
  entries: ActivityLog[];
  loading: boolean;
}

export function useRecentActivity(householdId: string | null, count = 8) {
  const key = `${householdId ?? 'none'}:${count}`;
  const [state, setState] = useState<ActivityState>({
    key,
    entries: [],
    loading: Boolean(householdId),
  });

  useEffect(() => {
    if (!householdId) return undefined;
    return watchRecentActivity(
      householdId,
      (value) => setState({ key, entries: value, loading: false }),
      count,
    );
  }, [householdId, count, key]);

  const current = state.key === key
    ? state
    : { key, entries: [] as ActivityLog[], loading: Boolean(householdId) };

  return { entries: current.entries, loading: current.loading };
}
