import { View } from 'react-native';

import { AppText } from '@/components/common';
import { useAppTheme } from '@/hooks/useAppTheme';
import type { ZakatCycleStatus } from '@/types';
import { cycleStatusLabel, cycleStatusTint } from '../format';
import { useZakatStrings } from '../useZakatStrings';

export function ZakatStatusChip({ status }: { status: ZakatCycleStatus }) {
  const t = useZakatStrings();
  const { palette } = useAppTheme();
  const tint = cycleStatusTint(status, palette);

  return (
    <View
      className="rounded-full px-2 py-0.5"
      style={{ backgroundColor: `${tint}18` }}
      accessibilityLabel={cycleStatusLabel(status, t)}
    >
      <AppText variant="caption" className="text-[10px] font-semibold" style={{ color: tint }}>
        {cycleStatusLabel(status, t)}
      </AppText>
    </View>
  );
}
