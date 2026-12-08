import { Pressable, View } from 'react-native';

import { AppText } from './AppText';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import type { ActivityLog } from '@/types';
import { activityLabel } from '@/utils/activity';
import { formatDate } from '@/utils/dates';

interface ActivityRowProps {
  entry: ActivityLog;
  /** When provided the row becomes tappable (usually opens the related list). */
  onPress?: () => void;
  tint?: string;
  /** Separator between rows of the same card. */
  divided?: boolean;
  testID?: string;
}

/**
 * Activity timeline row shared by Home and list details. The leading dot keeps
 * the timeline feeling light while the label and date stay easy to scan.
 */
export function ActivityRow({ entry, onPress, tint, divided = false, testID }: ActivityRowProps) {
  const t = useStrings();
  const { palette } = useAppTheme();
  const accent = tint ?? palette.primary;

  const content = (
    <View
      className={`flex-row items-center gap-3 px-4 py-3 ${divided ? 'border-t' : ''}`}
      style={divided ? { borderTopColor: palette.border } : undefined}
    >
      <View className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: accent }} />
      <AppText variant="caption" className="min-w-0 flex-1" numberOfLines={2}>
        {activityLabel(entry, t)}
      </AppText>
      <AppText variant="caption" muted className="shrink-0 text-[11px]">
        {formatDate(entry.createdAt)}
      </AppText>
    </View>
  );

  if (!onPress) {
    return <View testID={testID}>{content}</View>;
  }

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      testID={testID}
      className="active:opacity-70"
    >
      {content}
    </Pressable>
  );
}
