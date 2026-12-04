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
    partially_purchased: t.partiallyPurchased,
    purchased: t.purchased,
    unavailable: t.unavailable,
  };

  const color =
    status === 'active' || status === 'purchased'
      ? palette.success
      : status === 'partially_purchased'
        ? palette.warning
        : status === 'pending'
          ? palette.warning
          : palette.textMuted;
  const tinted = status !== 'draft' && status !== 'archived' && status !== 'unavailable';

  return (
    <View
      className="flex-row items-center gap-1.5 rounded-full border px-2.5 py-1"
      style={{
        borderColor: tinted ? `${color}44` : palette.border,
        backgroundColor: tinted ? `${color}14` : palette.surfaceMuted,
      }}
    >
      <View
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: tinted ? color : palette.textMuted }}
      />
      <AppText variant="caption" className="text-[11px] font-semibold" style={{ color }}>
        {labels[status]}
      </AppText>
    </View>
  );
}
