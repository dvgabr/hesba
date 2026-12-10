import { View } from 'react-native';

import { AppText, Card, IconBadge, PrimaryButton } from '@/components/common';
import { useAppTheme } from '@/hooks/useAppTheme';
import { fill } from '../format';
import { useZakatStrings } from '../useZakatStrings';

/**
 * Shows whether Zakat still matches the Savings screen and offers the one-way
 * pull. Savings is the source, so a sync can only change Zakat; the
 * confirmation happens in the screen before this button's handler runs.
 */
export function ZakatSavingsCard({
  pending,
  savingsCount,
  busy,
  onSync,
  onOpenSavings,
}: {
  pending: number;
  savingsCount: number;
  busy: boolean;
  onSync: () => void;
  onOpenSavings: () => void;
}) {
  const t = useZakatStrings();
  const { palette } = useAppTheme();
  const upToDate = pending === 0 || savingsCount === 0;
  const tint = upToDate ? palette.success : palette.warning;

  return (
    <Card className="mb-4">
      <View className="flex-row items-center gap-3">
        <IconBadge icon="sync-outline" color={tint} />
        <View className="min-w-0 flex-1">
          <AppText variant="caption" className="font-semibold">
            {t.syncTitle}
          </AppText>
          <AppText
            variant="caption"
            className="text-[11px]"
            style={{ color: upToDate ? palette.textMuted : palette.warning }}
          >
            {upToDate
              ? savingsCount === 0
                ? t.syncHint
                : t.syncUpToDate
              : fill(t.syncPending, { count: pending })}
          </AppText>
        </View>
        <PrimaryButton
          label={t.syncNow}
          icon="sync"
          size="sm"
          variant="secondary"
          loading={busy}
          disabled={upToDate}
          onPress={onSync}
          testID="zakat-sync-savings"
        />
      </View>
      <View className="mt-2 flex-row items-center justify-between gap-2">
        <AppText variant="caption" muted className="min-w-0 flex-1 text-[10px]">
          {t.syncHint}
        </AppText>
        <PrimaryButton
          label={t.fromSavings}
          size="sm"
          variant="ghost"
          onPress={onOpenSavings}
          testID="zakat-open-savings"
        />
      </View>
    </Card>
  );
}
