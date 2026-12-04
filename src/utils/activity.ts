import type { Strings } from '@/localization';
import type { ActivityLog } from '@/types';

/**
 * Human readable activity line. Stored actions are enum values, so they are
 * translated here instead of being shown as `list_created` in the timeline.
 */
export function activityLabel(entry: ActivityLog, t: Strings): string {
  const base = t.activityActions[entry.action];
  const name = entry.metadata?.name;
  return typeof name === 'string' && name.length > 0 ? `${base} · ${name}` : base;
}
