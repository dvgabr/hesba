import { QuickAddView } from '@/features/quick-add/QuickAddView';

/**
 * Quick add tab. Without a `listId` param the view shows a picker of open
 * lists, so the feature is reachable from the main navigation even when no
 * list is open.
 */
export default function QuickAddTabScreen() {
  return <QuickAddView />;
}
