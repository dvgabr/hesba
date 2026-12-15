import { Suspense, useMemo, useState } from 'react';

import { router } from 'expo-router';
import { Alert, Pressable, View } from 'react-native';

import {
  AppText,
  IconButton,
  Card,
  DetailRow,
  ProgressBar,
  Screen,
  ScreenHeader,
  SegmentedControl,
  SectionHeader,
  StatTile,
  StatePanel,
} from '@/components/common';
import { BarChart, ChartFallback, DonutChart, LineChart } from '@/components/charts/lazy';
import { useCategories } from '@/features/categories/useCategories';
import { categoryName } from '@/features/categories/repository';
import { useAllPurchases } from '@/features/purchases/useAllPurchases';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import { formatDate, monthKey, monthKeysBack, monthRange, previousMonth } from '@/utils/dates';
import { buildMonthlyReportHtml } from '@/utils/monthlyReport';
import { shareMonthlyReportPdf } from '@/services/export/monthlyReport';
import { friendlyError } from '@/services/errors';
import { formatMoney, formatMoneyCompact, percentChange, sumMinor } from '@/utils/money';
import { aggregateByCategory, aggregateByMonth, topProducts } from '@/utils/prices';
import { budgetRows } from '@/utils/budgets';
import { useAppTheme } from '@/hooks/useAppTheme';
import { COLORS } from '@/theme';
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

const monthLabelCache = new Map<string, string>();

/** Renders a `YYYY-MM` key as a localized month name. */
function monthLabel(key: string, language: 'en' | 'ar', withYear = false): string {
  const cacheKey = `${language}:${key}:${withYear ? 'long' : 'short'}`;
  const cached = monthLabelCache.get(cacheKey);
  if (cached) return cached;
  const [year, month] = key.split('-').map(Number);
  if (!year || !month) return key;
  const formats = MONTH_FORMAT[language];
  const label = (withYear ? formats.long : formats.short).format(new Date(year, month - 1, 1));
  monthLabelCache.set(cacheKey, label);
  return label;
}

export default function ExpensesScreen() {
  const t = useStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const currency = usePreferencesStore((state) => state.currency);
  const { categories } = useCategories(householdId);
  const { purchases, loading, error } = useAllPurchases(householdId);

  // One pass over the purchases for every section on this screen.
  const monthlyTotals = useMemo(() => aggregateByMonth(purchases), [purchases]);
  const monthOptions = useMemo(
    () => [...monthlyTotals].reverse().map((month) => month.key),
    [monthlyTotals],
  );
  const fallbackKey = monthOptions[0] ?? monthKey(new Date());
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const selectedKey = pickedKey && monthOptions.includes(pickedKey) ? pickedKey : fallbackKey;
  const [selectedYear, selectedMonth] = selectedKey.split('-').map(Number);
  const year = selectedYear ?? new Date().getFullYear();
  const month = selectedMonth ?? new Date().getMonth() + 1;

  const report = useMemo(() => {
    const selectedRange = monthRange(year, month);
    const previous = previousMonth(year, month);
    const previousRange = monthRange(previous.year, previous.month);

    const selectedPurchases = purchases.filter(
      (purchase) =>
        purchase.purchasedAt >= selectedRange.start && purchase.purchasedAt < selectedRange.end,
    );
    const previousPurchases = purchases.filter(
      (purchase) =>
        purchase.purchasedAt >= previousRange.start && purchase.purchasedAt < previousRange.end,
    );

    const selectedTotal = sumMinor(selectedPurchases.map((purchase) => purchase.totalPriceMinor));
    const previousTotal = sumMinor(previousPurchases.map((purchase) => purchase.totalPriceMinor));
    const change = percentChange(selectedTotal, previousTotal);

    const trendKeys = monthKeysBack(6, new Date(year, month - 1, 1));
    const monthlyMap = new Map(monthlyTotals.map((entry) => [entry.key, entry.totalMinor]));
    const trendValues = trendKeys.map((key) => monthlyMap.get(key) ?? 0);

    const categoryTotals = aggregateByCategory(selectedPurchases);
    const categoryBreakdown = categories
      .map((category) => ({
        label: categoryName(category, language),
        value: categoryTotals[category.id] ?? 0,
        color: category.color,
      }))
      .filter((segment) => segment.value > 0)
      .sort((a, b) => b.value - a.value);

    const mainSegments = categoryBreakdown.slice(0, 6);
    const otherTotal = categoryBreakdown.slice(6).reduce((sum, segment) => sum + segment.value, 0);
    const donutSegments =
      otherTotal > 0
        ? [...mainSegments, { label: t.other, value: otherTotal, color: palette.textMuted }]
        : mainSegments;

    const rankedProducts = topProducts(selectedPurchases, 10);
    const maxProductSpend = Math.max(1, ...rankedProducts.map((item) => item.totalMinor));

    return {
      previousKey: previousRange.key,
      selectedPurchases,
      selectedTotal,
      previousTotal,
      change,
      trendKeys,
      trendValues,
      donutSegments,
      rankedProducts,
      maxProductSpend,
    };
  }, [categories, language, month, monthlyTotals, palette.textMuted, purchases, t.other, year]);

  // Budgets belong to the month on screen, not to today: the picker above moves
  // them with everything else on this page.
  const budgets = useMemo(
    () => budgetRows(categories, purchases, selectedKey),
    [categories, purchases, selectedKey],
  );

  const [sharingReport, setSharingReport] = useState(false);

  const shareReport = async () => {
    setSharingReport(true);
    try {
      const html = buildMonthlyReportHtml({
        monthLabel: monthLabel(selectedKey, language, true),
        appName: t.appName,
        currency,
        totalMinor: report.selectedTotal,
        previousTotalMinor: report.previousTotal,
        changePercent: report.change ?? null,
        purchaseCount: report.selectedPurchases.length,
        categories: report.donutSegments.map((segment) => ({
          label: segment.label,
          valueMinor: segment.value,
        })),
        products: report.rankedProducts.map((product) => ({
          name: product.name,
          quantity: 1,
          totalMinor: product.totalMinor,
        })),
        purchases: report.selectedPurchases.map((purchase) => ({
          date: formatDate(purchase.purchasedAt, language),
          product: purchase.productNameSnapshot,
          quantity: purchase.quantity,
          totalMinor: purchase.totalPriceMinor,
        })),
        generatedAt: Date.now(),
        language,
      });
      await shareMonthlyReportPdf(html, `hesba-${selectedKey}.pdf`);
    } catch (failure) {
      Alert.alert(t.expenses, friendlyError(failure, t.exportError, t.errors));
    } finally {
      setSharingReport(false);
    }
  };

  if (error) {
    return (
      <Screen testID="expenses-screen">
        <ScreenHeader title={t.expenses} subtitle={t.expensesSubtitle} showMenu />
        <StatePanel kind="error" title={t.somethingWrong} message={error} />
      </Screen>
    );
  }

  if (loading) {
    return (
      <Screen testID="expenses-screen">
        <ScreenHeader title={t.expenses} subtitle={t.expensesSubtitle} showMenu />
        <StatePanel kind="loading" title={t.loading} />
      </Screen>
    );
  }

  const changeColor =
    report.change === undefined || report.change === 0
      ? palette.textMuted
      : report.change > 0
        ? palette.danger
        : palette.success;

  return (
    <Screen testID="expenses-screen">
      <ScreenHeader
        title={t.expenses}
        subtitle={t.expensesSubtitle}
        showMenu
        action={
          <IconButton
            icon="share-outline"
            label={t.shareReport}
            disabled={sharingReport}
            onPress={() => void shareReport()}
            testID="share-report-button"
          />
        }
      />

      {monthOptions.length === 0 ? (
        <StatePanel
          kind="empty"
          icon="wallet-outline"
          title={t.noExpenseData}
          message={t.recentPurchasesHint}
        />
      ) : (
        <>
          <SegmentedControl
            value={selectedKey}
            options={monthOptions.map((key) => ({
              value: key,
              label: monthLabel(key, language, true),
            }))}
            onChange={setPickedKey}
            testID="expense-month-picker"
          />

          <Card variant="accent" className="mb-4">
            <AppText variant="label" accent>
              {monthLabel(selectedKey, language, true)}
            </AppText>
            <AppText
              variant="display"
              className="mt-1.5"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
              testID="expense-month-total"
            >
              {formatMoney(report.selectedTotal, currency)}
            </AppText>
            <View className="mt-2 flex-row flex-wrap items-center gap-2">
              {report.change !== undefined ? (
                <View
                  className="flex-row items-center gap-1 rounded-full px-2 py-0.5"
                  style={{ backgroundColor: `${changeColor}16` }}
                >
                  <AppText
                    variant="caption"
                    className="text-[12px] font-semibold"
                    style={{ color: changeColor }}
                  >
                    {`${report.change >= 0 ? '+' : ''}${report.change.toFixed(1)}%`}
                  </AppText>
                </View>
              ) : null}
              <AppText variant="caption" muted>
                {`${t.vsPreviousMonth}: ${formatMoney(report.previousTotal, currency)}`}
              </AppText>
            </View>
            <View className="mt-3 gap-1.5">
              <DetailRow label={t.expenseCount} value={String(report.selectedPurchases.length)} />
              <DetailRow
                label={t.averagePurchase}
                value={formatMoney(
                  report.selectedPurchases.length
                    ? Math.round(report.selectedTotal / report.selectedPurchases.length)
                    : 0,
                  currency,
                )}
              />
            </View>
          </Card>

          <View className="mb-4 flex-row gap-2">
            <View className="flex-1">
              <StatTile
                icon="pricetag-outline"
                label={t.categoryBreakdown}
                value={report.donutSegments[0]?.label ?? '—'}
                hint={
                  report.donutSegments[0]
                    ? formatMoneyCompact(report.donutSegments[0].value, currency)
                    : undefined
                }
                tint={report.donutSegments[0]?.color}
                size="md"
              />
            </View>
            <View className="flex-1">
              <StatTile
                icon="trophy-outline"
                label={t.topProducts}
                value={report.rankedProducts[0]?.name ?? '—'}
                hint={
                  report.rankedProducts[0]
                    ? formatMoneyCompact(report.rankedProducts[0].totalMinor, currency)
                    : undefined
                }
                tint={COLORS.amber}
                size="md"
              />
            </View>
          </View>

          <Card className="mb-4" tint={COLORS.indigo}>
            <SectionHeader title={t.monthlyTrend} icon="trending-up-outline" className="mb-2" />
            <Suspense fallback={<ChartFallback height={140} />}>
              <LineChart
                values={report.trendValues}
                labels={report.trendKeys.map((key) => monthLabel(key, language))}
                testID="monthly-spending-chart"
              />
            </Suspense>
          </Card>

          <Card className="mb-4" tint={COLORS.teal}>
            <SectionHeader title={t.categoryBreakdown} icon="pie-chart-outline" className="mb-2" />
            {report.donutSegments.length === 0 ? (
              <StatePanel kind="empty" title={t.noExpenseData} message={t.recentPurchasesHint} />
            ) : (
              <>
                <Suspense fallback={<ChartFallback height={160} />}>
                  <DonutChart
                    segments={report.donutSegments}
                    centerLabel={monthLabel(selectedKey, language)}
                    centerValue={formatMoney(report.selectedTotal, currency)}
                    testID="category-breakdown-chart"
                  />
                </Suspense>
                <View className="mt-3 gap-2">
                  {report.donutSegments.map((segment) => {
                    const share =
                      report.selectedTotal > 0 ? segment.value / report.selectedTotal : 0;
                    return (
                      <View key={segment.label} className="gap-1">
                        <View className="flex-row items-center gap-2">
                          <View
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: segment.color }}
                          />
                          <AppText variant="caption" numberOfLines={1} className="min-w-0 flex-1">
                            {segment.label}
                          </AppText>
                          <AppText variant="caption" muted className="shrink-0 text-[11px]">
                            {`${Math.round(share * 100)}%`}
                          </AppText>
                          <AppText variant="caption" muted className="shrink-0">
                            {formatMoney(segment.value, currency)}
                          </AppText>
                        </View>
                        <ProgressBar
                          value={segment.value}
                          max={Math.max(1, report.selectedTotal)}
                          color={segment.color}
                          height={4}
                        />
                      </View>
                    );
                  })}
                </View>
              </>
            )}
          </Card>

          {budgets.length > 0 ? (
            <Card className="mb-4" tint={COLORS.emerald}>
              <SectionHeader title={t.budgets} icon="pie-chart-outline" className="mb-2" />
              <View className="gap-3">
                {budgets.map((row) => {
                  const category = categories.find((item) => item.id === row.categoryId);
                  return (
                    <View key={row.categoryId} className="gap-1">
                      <View className="flex-row items-center gap-2">
                        <AppText variant="caption" numberOfLines={1} className="min-w-0 flex-1">
                          {category ? categoryName(category, language) : ''}
                        </AppText>
                        <AppText
                          variant="caption"
                          muted
                          className="shrink-0"
                          style={row.over ? { color: palette.danger } : undefined}
                        >
                          {`${formatMoney(row.spentMinor, currency)} / ${formatMoney(row.budgetMinor, currency)}`}
                        </AppText>
                      </View>
                      <ProgressBar
                        value={row.spentMinor}
                        max={Math.max(1, row.budgetMinor)}
                        color={row.over ? palette.danger : palette.primary}
                        height={4}
                      />
                    </View>
                  );
                })}
              </View>
            </Card>
          ) : null}

          <Card className="mb-4" tint={COLORS.amber}>
            <SectionHeader title={t.categoryComparison} icon="bar-chart-outline" className="mb-2" />
            {report.donutSegments.length === 0 ? (
              <StatePanel kind="empty" title={t.noExpenseData} message={t.recentPurchasesHint} />
            ) : (
              <Suspense fallback={<ChartFallback height={120} />}>
                <BarChart
                  values={report.donutSegments.map((segment) => segment.value)}
                  labels={report.donutSegments.map((segment) => segment.label.split(' ')[0] ?? segment.label)}
                  testID="category-comparison-chart"
                />
              </Suspense>
            )}
          </Card>

          <Card tint={COLORS.blue}>
            <SectionHeader title={t.topProducts} icon="trophy-outline" className="mb-3" />
            {report.rankedProducts.length === 0 ? (
              <StatePanel kind="empty" title={t.noExpenseData} message={t.recentPurchasesHint} />
            ) : (
              <View className="gap-3">
                {report.rankedProducts.map((item, index) => {
                  const productId = item.key.startsWith('name:') ? undefined : item.key;
                  const content = (
                    <View>
                      <View className="mb-1 flex-row justify-between gap-3">
                        <AppText variant="caption" numberOfLines={1} className="min-w-0 flex-1">
                          {`${index + 1}. ${item.name}`}
                        </AppText>
                        <AppText variant="caption" muted className="shrink-0">
                          {formatMoney(item.totalMinor, currency)}
                        </AppText>
                      </View>
                      <View
                        className="h-2 overflow-hidden rounded-full"
                        style={{ backgroundColor: palette.surfaceMuted }}
                      >
                        <View
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(2, (item.totalMinor / report.maxProductSpend) * 100)}%`,
                            backgroundColor: palette.primary,
                          }}
                        />
                      </View>
                    </View>
                  );

                  return productId ? (
                    <Pressable
                      key={item.key}
                      accessibilityRole="button"
                      accessibilityLabel={item.name}
                      onPress={() =>
                        router.push({ pathname: '/product/[id]', params: { id: productId } })
                      }
                      className="active:opacity-70"
                    >
                      {content}
                    </Pressable>
                  ) : (
                    <View key={item.key}>{content}</View>
                  );
                })}
              </View>
            )}
          </Card>
        </>
      )}
    </Screen>
  );
}
