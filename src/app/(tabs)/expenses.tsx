import { View } from 'react-native';

import {
  AppText,
  Card,
  DetailRow,
  Screen,
  ScreenHeader,
  SectionHeader,
  StatePanel,
} from '@/components/common';
import { BarChart, DonutChart, LineChart } from '@/components/charts';
import { useCategories } from '@/features/categories/useCategories';
import { categoryName } from '@/features/categories/repository';
import { usePurchasesInRange } from '@/features/purchases/usePurchasesInRange';
import { useStrings } from '@/hooks/useStrings';
import { monthKeysBack, monthRange, previousMonth } from '@/utils/dates';
import { formatMoney, percentChange, sumMinor } from '@/utils/money';
import { aggregateByCategory, aggregateByMonth, topProducts } from '@/utils/prices';
import { useAppTheme } from '@/hooks/useAppTheme';
import { usePreferencesStore } from '@/store/preferences';
import { useSessionStore } from '@/store/session';

const SHORT_MONTH = new Intl.DateTimeFormat('en-US', { month: 'short' });

function shortMonth(key: string): string {
  const [year, month] = key.split('-').map(Number);
  return year && month ? SHORT_MONTH.format(new Date(year, month - 1, 1)) : key;
}

export default function ExpensesScreen() {
  const t = useStrings();
  const { palette } = useAppTheme();
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const currency = usePreferencesStore((state) => state.currency);
  const { categories } = useCategories(householdId);

  const now = new Date();
  const trendKeys = monthKeysBack(6, now);
  const firstKey = trendKeys[0] ?? `${now.getFullYear()}-01`;
  const [firstYear, firstMonth] = firstKey.split('-').map(Number);
  const trendRange = monthRange(firstYear ?? now.getFullYear(), firstMonth ?? 1);
  const currentRange = monthRange(now.getFullYear(), now.getMonth() + 1);
  const previous = previousMonth(now.getFullYear(), now.getMonth() + 1);
  const previousRange = monthRange(previous.year, previous.month);

  const { purchases, loading, error } = usePurchasesInRange(householdId, trendRange.start, currentRange.end);
  const currentPurchases = purchases.filter(
    (purchase) => purchase.purchasedAt >= currentRange.start && purchase.purchasedAt < currentRange.end,
  );
  const previousPurchases = purchases.filter(
    (purchase) => purchase.purchasedAt >= previousRange.start && purchase.purchasedAt < previousRange.end,
  );

  const currentTotal = sumMinor(currentPurchases.map((purchase) => purchase.totalPriceMinor));
  const previousTotal = sumMinor(previousPurchases.map((purchase) => purchase.totalPriceMinor));
  const change = percentChange(currentTotal, previousTotal);
  const monthlyMap = new Map(
    aggregateByMonth(purchases).map((month) => [month.key, month.totalMinor]),
  );
  const trendValues = trendKeys.map((key) => monthlyMap.get(key) ?? 0);

  const currentCategoryTotals = aggregateByCategory(currentPurchases);
  const categoryBreakdown = categories
    .map((category) => ({
      label: categoryName(category),
      value: currentCategoryTotals[category.id] ?? 0,
      color: category.color,
    }))
    .filter((segment) => segment.value > 0)
    .sort((a, b) => b.value - a.value);
  const mainSegments = categoryBreakdown.slice(0, 6);
  const otherTotal = categoryBreakdown.slice(6).reduce((sum, segment) => sum + segment.value, 0);
  const donutSegments = otherTotal > 0
    ? [...mainSegments, { label: t.other ?? 'Other', value: otherTotal, color: palette.textMuted }]
    : mainSegments;

  const rankedProducts = topProducts(purchases, 10);
  const maxProductSpend = Math.max(1, ...rankedProducts.map((item) => item.totalMinor));

  if (error) {
    return (
      <Screen testID="expenses-screen">
        <ScreenHeader title={t.expenses} subtitle={t.tagline} />
        <StatePanel kind="error" title={t.somethingWrong} message={error} />
      </Screen>
    );
  }

  return (
    <Screen testID="expenses-screen">
      <ScreenHeader title={t.expenses} subtitle={t.tagline} />

      <Card className="mb-4">
        <SectionHeader title={t.monthlyExpenses} className="mb-3" />
        <AppText variant="title">{formatMoney(currentTotal, currency)}</AppText>
        <View className="mt-3 gap-2">
          <DetailRow label={t.thisMonth} value={`${currentPurchases.length} ${t.recentPurchases.toLowerCase()}`} />
          <DetailRow
            label={t.previousMonth}
            value={`${formatMoney(previousTotal, currency)}${change === undefined ? '' : ` (${change >= 0 ? '+' : ''}${change.toFixed(1)}%)`}`}
          />
          <DetailRow
            label={t.averagePrice}
            value={formatMoney(currentPurchases.length ? Math.round(currentTotal / currentPurchases.length) : 0, currency)}
          />
        </View>
      </Card>

      <Card className="mb-4">
        <SectionHeader title={t.monthlyTrend} className="mb-2" />
        {loading || purchases.length === 0 ? (
          <StatePanel kind="empty" title={t.noExpenseData} message={t.noPriceHistory} />
        ) : (
          <LineChart values={trendValues} labels={trendKeys.map(shortMonth)} testID="monthly-spending-chart" />
        )}
      </Card>

      <Card className="mb-4">
        <SectionHeader title={t.categoryBreakdown} className="mb-2" />
        {donutSegments.length === 0 ? (
          <StatePanel kind="empty" title={t.noExpenseData} message={t.noPriceHistory} />
        ) : (
          <>
            <DonutChart
              segments={donutSegments}
              centerLabel={t.thisMonth}
              centerValue={formatMoney(currentTotal, currency)}
              testID="category-breakdown-chart"
            />
            <View className="mt-3 gap-2">
              {donutSegments.map((segment) => (
                <View key={segment.label} className="flex-row items-center justify-between gap-3">
                  <View className="flex-row items-center gap-2">
                    <View className="h-3 w-3 rounded-full" style={{ backgroundColor: segment.color }} />
                    <AppText variant="caption">{segment.label}</AppText>
                  </View>
                  <AppText variant="caption" muted>
                    {formatMoney(segment.value, currency)}
                  </AppText>
                </View>
              ))}
            </View>
          </>
        )}
      </Card>

      <Card className="mb-4">
        <SectionHeader title={t.categoryComparison} className="mb-2" />
        {donutSegments.length === 0 ? (
          <StatePanel kind="empty" title={t.noExpenseData} message={t.noPriceHistory} />
        ) : (
          <BarChart
            values={donutSegments.map((segment) => segment.value)}
            labels={donutSegments.map((segment) => segment.label.split(' ')[0] ?? segment.label)}
            testID="category-comparison-chart"
          />
        )}
      </Card>

      <Card>
        <SectionHeader title={t.topProducts} className="mb-3" />
        {rankedProducts.length === 0 ? (
          <StatePanel kind="empty" title={t.noExpenseData} message={t.noPriceHistory} />
        ) : (
          <View className="gap-3">
            {rankedProducts.map((item, index) => (
              <View key={item.key}>
                <View className="mb-1 flex-row justify-between gap-3">
                  <AppText variant="caption" numberOfLines={1}>
                    {`${index + 1}. ${item.name}`}
                  </AppText>
                  <AppText variant="caption" muted>
                    {formatMoney(item.totalMinor, currency)}
                  </AppText>
                </View>
                <View className="h-2 overflow-hidden rounded-full" style={{ backgroundColor: palette.border }}>
                  <View
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(2, (item.totalMinor / maxProductSpend) * 100)}%`,
                      backgroundColor: palette.primary,
                    }}
                  />
                </View>
              </View>
            ))}
          </View>
        )}
      </Card>
    </Screen>
  );
}
