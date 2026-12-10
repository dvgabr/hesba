import { View } from 'react-native';

import { AppText, Card, ProgressBar } from '@/components/common';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage } from '@/hooks/useStrings';
import type { CurrencyCode, ZakatCycle } from '@/types';
import { formatMoney } from '@/utils/money';
import { paymentProgressPercent } from '../calculations';
import { cycleStatusTint, formatZakatDate, formatZakatHijri } from '../format';
import { useZakatStrings } from '../useZakatStrings';
import { ZakatStatusChip } from './ZakatStatusChip';

export function ZakatCycleCard({
  cycle,
  currency,
  onPress,
}: {
  cycle: ZakatCycle;
  currency: CurrencyCode;
  onPress: () => void;
}) {
  const t = useZakatStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const tint = cycleStatusTint(cycle.status, palette);
  const progress = paymentProgressPercent(cycle.totalPaidMinor, cycle.totalZakatDueMinor);

  return (
    <Card className="mb-2.5" tint={tint} onPress={onPress} testID={`zakat-cycle-${cycle.id}`}>
      <View className="flex-row items-start justify-between gap-3">
        <View className="min-w-0 flex-1">
          <AppText variant="caption" className="font-semibold" numberOfLines={2}>
            {formatZakatHijri(cycle.hijriYear, cycle.hijriMonth, cycle.hijriDay, language)}
          </AppText>
          <AppText variant="caption" muted className="mt-0.5 text-[11px]" numberOfLines={1}>
            {formatZakatDate(cycle.dueDate, language)}
          </AppText>
        </View>
        <ZakatStatusChip status={cycle.status} />
      </View>

      <View className="mt-3 flex-row items-end justify-between gap-3">
        <View className="min-w-0 flex-1">
          <AppText variant="caption" muted className="text-[10px]">
            {`${t.zakatDue}: ${formatMoney(cycle.totalZakatDueMinor, currency)}`}
          </AppText>
          <AppText variant="caption" muted className="mt-0.5 text-[10px]">
            {`${t.totalPaid}: ${formatMoney(cycle.totalPaidMinor, currency)}`}
          </AppText>
        </View>
        <AppText variant="heading" className="text-[15px]" style={{ color: tint }}>
          {formatMoney(cycle.remainingMinor, currency)}
        </AppText>
      </View>

      <View className="mt-2">
        <ProgressBar
          value={progress}
          max={100}
          color={cycle.status === 'fully_paid' ? palette.success : tint}
          height={5}
        />
      </View>
    </Card>
  );
}
