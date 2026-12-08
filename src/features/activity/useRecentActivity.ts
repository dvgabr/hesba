import type { ActivityLog } from '@/types';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { selectRecentActivity } from './repository';

const EMPTY: ActivityLog[] = [];

export function useRecentActivity(householdId: string | null, count = 8) {
  const key = `activity:${count}`;
  const { data, loading } = useLocalQuery(key, (store) => selectRecentActivity(store, count), ['activityLogs']);

  if (!householdId) return { entries: EMPTY, loading: false };
  return { entries: data ?? EMPTY, loading };
}
