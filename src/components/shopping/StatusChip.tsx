import { View } from 'react-native';

import { AppText } from '@/components/common';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import type { ItemStatus, ListStatus } from '@/types';

type ChipStatus = ItemStatus | ListStatus;

export function StatusChip({ status }: { status: ChipStatus }) {
  const t = useStrings();
  const { palette } = useAppTheme();

  const labels: Record<ChipStatus, string> = {
    draft: t.draft,
    active: t.active,
    completed: t.completed,
    archived: t.archived,
    pending: t.pending,
    partially_purchased: t.purchased,
    purchased: t.purchased,
    unavailable: t.unavailable,
  };

  const positive = ['active', 'purchased', 'partially_purchased'].includes(status);
  const muted = ['archived', 'unavailable', 'draft'].includes(status);

  return (
    <View
      className="rounded-full border px-2.5 py-1"
      style={{
        borderColor: positive ? palette.success : muted ? palette.border : palette.warning,
        backgroundColor: positive ? `${palette.success}18` : palette.surfaceMuted,
      }}
    >
      <AppText variant="caption" style={{ color: positive ? palette.success : palette.textMuted }}>
        {labels[status]}
      </AppText>
    </View>
  );
}
