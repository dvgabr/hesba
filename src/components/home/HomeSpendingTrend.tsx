import { View } from 'react-native';

import { AppText, Card, SectionHeader, StatePanel } from '@/components/common';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import { COLORS } from '@/theme';
import { usePreferencesStore } from '@/store/preferences';
import { formatMonthShort } from '@/utils/dates';
import { MASKED_AMOUNT, formatMoney } from '@/utils/money';

export interface TrendPoint {
  /** `YYYY-MM`, matching the purchase aggregation. */
  key: string;
  year: number;
  month: number;
  totalMinor: number;
}

const BAR_HEIGHT = 64;

/**
 * Six months of spending as plain views.
 *
 * The expenses screen draws a real chart with SVG, but the home screen should
 * not pull that module in for a glance. A row of proportional bars conveys the
 * trend, costs nothing to render, and keeps the current month highlighted.
 */
export function HomeSpendingTrend({
  points,
  onViewAll,
}: {
  points: readonly TrendPoint[];
  onViewAll: () => void;
}) {
  const t = useStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const currency = usePreferencesStore((state) => state.currency);
  const hideAmounts = usePreferencesStore((state) => state.hideAmounts);

  const currentKey = points[points.length - 1]?.key;
  const maxMinor = Math.max(...points.map((point) => point.totalMinor), 1);
  const hasSpending = points.some((point) => point.totalMinor > 0);

  return (
    <>
      <SectionHeader
        title={t.monthlyTrend}
        icon="bar-chart-outline"
        tint={COLORS.blue}
        actionLabel={t.viewAll}
        onAction={onViewAll}
        className="mb-3"
      />
      <Card className="mb-6" tint={COLORS.blue}>
        {hasSpending ? (
          <>
            <View className="flex-row items-end gap-2" testID="home-trend-bars">
              {points.map((point) => {
                const current = point.key === currentKey;
                const height =
                  point.totalMinor > 0
                    ? Math.max(6, Math.round((point.totalMinor / maxMinor) * BAR_HEIGHT))
                    : 3;
                const label = formatMonthShort(point.year, point.month, language);
                const amount = hideAmounts
                  ? MASKED_AMOUNT
                  : formatMoney(point.totalMinor, currency);

                return (
                  <View
                    key={point.key}
                    accessible
                    accessibilityLabel={`${label} ${amount}`}
                    className="flex-1 items-center justify-end gap-1.5"
                    testID={`home-trend-${point.key}`}
                  >
                    <View
                      className="w-full rounded-md"
                      style={{
                        height,
                        backgroundColor: current ? COLORS.blue : `${COLORS.blue}4D`,
                      }}
                    />
                    <AppText
                      variant="caption"
                      muted={!current}
                      className={`text-[10px] ${current ? 'font-semibold' : ''}`}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.7}
                      style={current ? { color: palette.text } : undefined}
                    >
                      {label}
                    </AppText>
                  </View>
                );
              })}
            </View>
            <AppText variant="caption" muted className="mt-2.5 text-[11px]">
              {t.monthlyTrendHint}
            </AppText>
          </>
        ) : (
          <StatePanel kind="empty" title={t.noMonthlyTrend} />
        )}
      </Card>
    </>
  );
}
