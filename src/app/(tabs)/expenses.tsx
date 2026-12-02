import { Suspense, useState } from 'react';

import { Pressable, ScrollView, View } from 'react-native';

import {
  AppText,
  Card,
  DetailRow,
  Screen,
  ScreenHeader,
  SectionHeader,
  StatePanel,
} from '@/components/common';
import { BarChart, ChartFallback, DonutChart, LineChart } from '@/components/charts/lazy';
import { useCategories } from '@/features/categories/useCategories';
import { categoryName } from '@/features/categories/repository';
import { useAllPurchases } from '@/features/purchases/useAllPurchases';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import { monthKey, monthKeysBack, monthRange, previousMonth } from '@/utils/dates';
import { formatMoney, percentChange, sumMinor } from '@/utils/money';
import { aggregateByCategory, aggregateByMonth, topProducts } from '@/utils/prices';
import { useAppTheme } from '@/hooks/useAppTheme';
import { usePreferencesStore } from '@/store/preferences';
import { useSessionStore } from '@/store/session';

const MONTH_FORMAT = {
  en: {
    long: new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }),
    short: new Intl.DateTimeFormat('en-US', { month: 'short' }),
  },
  ar: {
    long: new Intl.DateTimeFormat('ar-EG', { month: 'long', year: 'numeric' }),
    short: new Intl.DateTimeFormat('ar-EG', { month: 'short' }),
  },
};

/** Renders a `YYYY-MM` key as a localized month name. */
function monthLabel(key: string, language: 'en' | 'ar', withYear = false): string {
  const [year, month] = key.split('-').map(Number);
  if (!year || !month) return key;
  const formats = MONTH_FORMAT[language];
  return (withYear ? formats.long : formats.short).format(new Date(year, month - 1, 1));
}

export default function ExpensesScreen() {
  const t = useStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const currency = usePreferencesStore((state) => state.currency);
  const { categories } = useCategories(householdId);
  const { purchases, loading, error } = useAllPurchases(householdId);

  // Only offer months that actually have purchase records; newest comes first.
  const monthlyTotals = aggregateByMonth(purchases);
  const monthOptions = [...monthlyTotals].reverse().map((month) => month.key);
  const fallbackKey = monthOptions[0] ?? monthKey(new Date());
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const selectedKey =
    pickedKey && monthOptions.includes(pickedKey) ? pickedKey : fallbackKey;
  const [selectedYear, selectedMonth] = selectedKey.split('-').map(Number);
  const year = selectedYear ?? new Date().getFullYear();
  const month = selectedMonth ?? new Date().getMonth() + 1;

  const selectedRange = monthRange(year, month);
  const previous = previousMonth(year, month);
  const previousRange = monthRange(previous.year, previous.month);
  const previousKey = previousRange.key;

  const selectedPurchases = purchases.filter(
    (purchase) => purchase.purchasedAt >= selectedRange.start && purchase.purchasedAt < selectedRange.end,
  );
  const previousPurchases = purchases.filter(
    (purchase) => purchase.purchasedAt >= previousRange.start && purchase.purchasedAt < previousRange.end,
  );

  const selectedTotal = sumMinor(selectedPurchases.map((purchase) => purchase.totalPriceMinor));
  const previousTotal = sumMinor(previousPurchases.map((purchase) => purchase.totalPriceMinor));
  const change = percentChange(selectedTotal, previousTotal);

  const trendKeys = monthKeysBack(6, new Date(year, month - 1, 1));
  const monthlyMap = new Map(monthlyTotals.map((entry) => [entry.key, entry.totalMinor]));
  const trendValues = trendKeys.map((key) => monthlyMap.get(key) ?? 0);

  const selectedCategoryTotals = aggregateByCategory(selectedPurchases);
  const categoryBreakdown = categories
    .map((category) => ({
      label: categoryName(category, language),
      value: selectedCategoryTotals[category.id] ?? 0,
      color: category.color,
    }))
    .filter((segment) => segment.value > 0)
    .sort((a, b) => b.value - a.value);
  const mainSegments = categoryBreakdown.slice(0, 6);
  const otherTotal = categoryBreakdown.slice(6).reduce((sum, segment) => sum + segment.value, 0);
  const donutSegments = otherTotal > 0
    ? [...mainSegments, { label: t.other ?? 'Other', value: otherTotal, color: palette.textMuted }]
    : mainSegments;

  const rankedProducts = topProducts(selectedPurchases, 10);
  const maxProductSpend = Math.max(1, ...rankedProducts.map((item) => item.totalMinor));

  if (error) {
    return (
      <Screen testID="expenses-screen">
        <ScreenHeader title={t.expenses} subtitle={t.tagline} />
        <StatePanel kind="error" title={t.somethingWrong} message={error} />
      </Screen>
    );
  }

  if (loading) {
    return (
      <Screen testID="expenses-screen">
        <ScreenHeader title={t.expenses} subtitle={t.tagline} />
        <StatePanel kind="loading" title={t.loading} />
      </Screen>
    );
  }

  return (
    <Screen testID="expenses-screen">
      <ScreenHeader title={t.expenses} subtitle={t.tagline} />

      {monthOptions.length === 0 ? (
        <StatePanel kind="empty" title={t.noExpenseData} message={t.noPriceHistory} />
      ) : (
        <>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
            className="mb-4"
            testID="expense-month-picker"
          >
            {monthOptions.map((key) => {
              const active = key === selectedKey;
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={monthLabel(key, language, true)}
                  onPress={() => setPickedKey(key)}
                  testID={`expense-month-${key}`}
                  className="rounded-full border px-3 py-2"
                  style={{
                    borderColor: active ? palette.primary : palette.border,
                    backgroundColor: active ? `${palette.primary}1F` : palette.surface,
                  }}
                >
                  <AppText variant="caption" style={{ color: active ? palette.primary : palette.text }}>
                    {monthLabel(key, language, true)}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>

          <Card className="mb-4">
            <SectionHeader title={t.monthlyExpenses} icon="wallet-outline" className="mb-1" />
            <AppText variant="caption" muted className="mb-2">
              {monthLabel(selectedKey, language, true)}
            </AppText>
            <AppText variant="title" testID="expense-month-total">{formatMoney(selectedTotal, currency)}</AppText>
            <View className="mt-3 gap-2">
              <DetailRow
                label={t.expenseCount}
                value={String(selectedPurchases.length)}
              />
              <DetailRow
                label={monthLabel(previousKey, language, true)}
                value={`${formatMoney(previousTotal, currency)}${change === undefined ? '' : ` (${change >= 0 ? '+' : ''}${change.toFixed(1)}%)`}`}
              />
              <DetailRow
                label={t.averagePrice}
                value={formatMoney(
                  selectedPurchases.length ? Math.round(selectedTotal / selectedPurchases.length) : 0,
                  currency,
                )}
              />
            </View>
          </Card>

          <Card className="mb-4">
            <SectionHeader title={t.monthlyTrend} icon="trending-up-outline" className="mb-2" />
            <Suspense fallback={<ChartFallback height={140} />}>
              <LineChart
                values={trendValues}
                labels={trendKeys.map((key) => monthLabel(key, language))}
                testID="monthly-spending-chart"
              />
            </Suspense>
          </Card>

          <Card className="mb-4">
            <SectionHeader title={t.categoryBreakdown} icon="pie-chart-outline" className="mb-2" />
            {donutSegments.length === 0 ? (
              <StatePanel kind="empty" title={t.noExpenseData} message={t.noPriceHistory} />
            ) : (
              <>
                <Suspense fallback={<ChartFallback height={160} />}>
                  <DonutChart
                    segments={donutSegments}
                    centerLabel={monthLabel(selectedKey, language)}
                    centerValue={formatMoney(selectedTotal, currency)}
                    testID="category-breakdown-chart"
                  />
                </Suspense>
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
            <SectionHeader title={t.categoryComparison} icon="bar-chart-outline" className="mb-2" />
            {donutSegments.length === 0 ? (
              <StatePanel kind="empty" title={t.noExpenseData} message={t.noPriceHistory} />
            ) : (
              <Suspense fallback={<ChartFallback height={120} />}>
                <BarChart
                  values={donutSegments.map((segment) => segment.value)}
                  labels={donutSegments.map((segment) => segment.label.split(' ')[0] ?? segment.label)}
                  testID="category-comparison-chart"
                />
              </Suspense>
            )}
          </Card>

          <Card>
            <SectionHeader title={t.topProducts} icon="trophy-outline" className="mb-3" />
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
        </>
      )}
    </Screen>
  );
}
