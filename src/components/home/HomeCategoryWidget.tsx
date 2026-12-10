import { View } from 'react-native';

import {
  AppText,
  Card,
  ProgressBar,
  SectionHeader,
  StatePanel,
} from '@/components/common';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import { COLORS } from '@/theme';
import { usePreferencesStore } from '@/store/preferences';
import { MASKED_AMOUNT, formatMoney } from '@/utils/money';

export interface CategorySpendRow {
  key: string;
  name: string;
  totalMinor: number;
  color: string;
}

/**
 * Where this month's money went, as a few labelled share bars.
 *
 * The hero card already carries the total, so this widget is about shape, not
 * another number: it answers "was it groceries or the pharmacy?" without
 * opening the expenses screen.
 */
export function HomeCategoryWidget({
  rows,
  totalMinor,
  otherMinor = 0,
  onViewAll,
}: {
  rows: readonly CategorySpendRow[];
  /** The full month total, so a row's share is honest even with a cut list. */
  totalMinor: number;
  /** Spend from categories outside the visible rows, folded into one line. */
  otherMinor?: number;
  onViewAll: () => void;
}) {
  const t = useStrings();
  const { palette } = useAppTheme();
  const currency = usePreferencesStore((state) => state.currency);
  const hideAmounts = usePreferencesStore((state) => state.hideAmounts);

  return (
    <>
      <SectionHeader
        title={t.spendingByCategory}
        icon="pie-chart-outline"
        tint={COLORS.violet}
        actionLabel={t.viewAll}
        onAction={onViewAll}
        className="mb-3"
      />
      <Card className="mb-6" tint={COLORS.violet}>
        {rows.length === 0 ? (
          <StatePanel
            kind="empty"
            title={t.noSpendingByCategory}
            message={t.spendingByCategoryHint}
          />
        ) : (
          <View className="gap-3">
            {rows.map((row) => {
              const share = totalMinor > 0 ? row.totalMinor / totalMinor : 0;
              return (
                <View key={row.key} className="gap-1.5" testID={`home-category-${row.key}`}>
                  <View className="flex-row items-center gap-2">
                    <View
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: row.color }}
                    />
                    <AppText
                      variant="caption"
                      className="min-w-0 flex-1 font-medium"
                      numberOfLines={1}
                    >
                      {row.name}
                    </AppText>
                    <AppText variant="caption" className="shrink-0 font-semibold">
                      {hideAmounts ? MASKED_AMOUNT : formatMoney(row.totalMinor, currency)}
                    </AppText>
                    <AppText
                      variant="caption"
                      muted
                      className="w-9 shrink-0 text-right text-[11px]"
                    >
                      {`${Math.round(share * 100)}%`}
                    </AppText>
                  </View>
                  <ProgressBar
                    value={row.totalMinor}
                    max={totalMinor}
                    color={row.color}
                    height={5}
                  />
                </View>
              );
            })}

            {otherMinor > 0 ? (
              <View
                className="flex-row items-center justify-between gap-3 border-t pt-2.5"
                style={{ borderTopColor: palette.border }}
              >
                <AppText variant="caption" muted className="min-w-0 flex-1">
                  {t.otherCategories}
                </AppText>
                <AppText variant="caption" muted className="shrink-0">
                  {hideAmounts ? MASKED_AMOUNT : formatMoney(otherMinor, currency)}
                </AppText>
              </View>
            ) : null}
          </View>
        )}
      </Card>
    </>
  );
}
