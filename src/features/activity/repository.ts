import type { ActivityLog } from '@/types';
import { watchLocalRows, type LocalData } from '@/services/local/db';

export function selectRecentActivity(data: LocalData, count: number): ActivityLog[] {
  return [...data.activityLogs].sort((a, b) => b.createdAt - a.createdAt).slice(0, count);
}

export function watchRecentActivity(
  _householdId: string,
  listener: (entries: ActivityLog[]) => void,
  count = 8,
): () => void {
  return watchLocalRows(
    (data) => data.activityLogs,
    (entries) => listener([...entries].sort((a, b) => b.createdAt - a.createdAt).slice(0, count)),
  );
}
