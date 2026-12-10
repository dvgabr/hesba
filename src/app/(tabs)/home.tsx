import { useCallback, useMemo, useState } from 'react';
import type { ComponentProps } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { Pressable, View } from 'react-native';

import {
  ActivityRow,
  AppText,
  Card,
  DrawerMenuButton,
  IconBadge,
  IconButton,
  PrimaryButton,
  Screen,
  SectionHeader,
  StatTile,
  StatePanel,
} from '@/components/common';
import { ShoppingListCard } from '@/components/shopping';
import { HomeCategoryWidget, HomeDuesWidget, HomeSpendingTrend } from '@/components/home';
import { useCategories } from '@/features/categories/useCategories';
import { categoryName } from '@/features/categories/repository';
import { useHomeWidget } from '@/features/widgets/useHomeWidget';
import { useDues } from '@/features/dues/useDues';
import { productDisplayName, suggestProducts } from '@/features/products/productMatching';
import { useProducts } from '@/features/products/useProducts';
import { useMonthlyPurchases } from '@/features/purchases/useMonthlyPurchases';
import { usePurchasesInRange } from '@/features/purchases/usePurchasesInRange';
import { useRecentPurchases } from '@/features/purchases/useRecentPurchases';
import { useSavings } from '@/features/savings/useSavings';
import { useShoppingLists } from '@/features/shopping-lists/useShoppingLists';
import { useZakatDashboard } from '@/features/zakat/useZakat';
import { useZakatStrings } from '@/features/zakat/useZakatStrings';
import { useRecentActivity } from '@/features/activity/useRecentActivity';
import { useIsagha } from '@/hooks/useIsagha';
import { useRates } from '@/hooks/useRates';
import { useStrings, useLanguage } from '@/hooks/useStrings';
import { useAppTheme } from '@/hooks/useAppTheme';
import { COLORS } from '@/theme';
import { unitLabel } from '@/constants/units';
import { formatDate, monthKeysBack, previousMonth } from '@/utils/dates';
import {
  MASKED_AMOUNT,
  formatMoney,
  formatMoneyCompact,
  percentChange,
  sumMinor,
} from '@/utils/money';
import { aggregateByMonth, topCategoryTotals } from '@/utils/prices';
import { dueDetailHref } from '@/utils/navigation';
import { savingsValuation } from '@/utils/savings';
import type { Due, ShoppingList } from '@/types';
import { usePreferencesStore } from '@/store/preferences';
import { useSessionStore } from '@/store/session';

interface QuickAction {
  key: string;
  label: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  tint: string;
  onPress: () => void;
}

function QuickActionTile({ action }: { action: QuickAction }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={action.label}
      onPress={action.onPress}
      testID={`home-quick-${action.key}`}
      className="min-w-0 flex-1 items-center gap-1.5 rounded-2xl border px-1.5 py-2.5 active:opacity-70"
      style={{ borderColor: `${action.tint}33`, backgroundColor: `${action.tint}0A` }}
    >
      <IconBadge icon={action.icon} color={action.tint} size="md" />
      <AppText variant="caption" className=" text-center text-[11px] font-medium" numberOfLines={1}>
        {action.label}
      </AppText>
    </Pressable>
  );
}

export default function HomeScreen() {
  const t = useStrings();
  const zt = useZakatStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const session = useSessionStore((state) => state.session);
  const currency = usePreferencesStore((state) => state.currency);
  const hideAmounts = usePreferencesStore((state) => state.hideAmounts);
  const toggleHideAmounts = usePreferencesStore((state) => state.toggleHideAmounts);
  const homeShowTrend = usePreferencesStore((state) => state.homeShowTrend);
  const homeShowCategory = usePreferencesStore((state) => state.homeShowCategory);
  const homeShowDues = usePreferencesStore((state) => state.homeShowDues);
  const householdId = session?.householdId ?? null;

  // A session left open across midnight on the 1st kept showing the previous
  // month; recomputing on focus costs one render and fixes it.
  const [now, setNow] = useState(() => new Date());
  useFocusEffect(
    useCallback(() => {
      setNow(new Date());
    }, []),
  );
  const thisYear = now.getFullYear();
  const thisMonth = now.getMonth() + 1;
  const previous = previousMonth(thisYear, thisMonth);

  const { lists, loading: listsLoading } = useShoppingLists(householdId, 'active');
  const { purchases } = useMonthlyPurchases(householdId, thisYear, thisMonth);
  const { purchases: previousPurchases } = useMonthlyPurchases(
    householdId,
    previous.year,
    previous.month,
  );
  const { purchases: recentPurchases } = useRecentPurchases(householdId, 3);
  const { entries } = useRecentActivity(householdId, 4);
  const { products } = useProducts(householdId);
  const { assets: savingsAssets } = useSavings(householdId);
  const { dashboard: zakat } = useZakatDashboard();
  const { rates } = useRates();
  const { prices: market } = useIsagha();
  const { dues } = useDues(householdId);
  const { categories } = useCategories(householdId);
  const savings = useMemo(
    () => savingsValuation(savingsAssets, currency, rates, market),
    [savingsAssets, currency, rates, market],
  );

  // The hero card compares this month with the previous one; the trend widget
  // needs the five months before that too, in a single range read.
  const trendWindow = useMemo(
    () => ({
      start: new Date(thisYear, thisMonth - 6, 1).getTime(),
      end: new Date(thisYear, thisMonth + 1, 1).getTime(),
    }),
    [thisYear, thisMonth],
  );
  const { purchases: trendPurchases } = usePurchasesInRange(
    householdId,
    trendWindow.start,
    trendWindow.end,
  );

  const recentProducts = useMemo(
    () => suggestProducts(products, { limit: 6, language }),
    [products, language],
  );
  const productById = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products],
  );

  const pendingItems = lists.reduce(
    (total, list) => total + Math.max(0, list.itemCount - list.purchasedCount),
    0,
  );
  const monthTotal = sumMinor(purchases.map((purchase) => purchase.totalPriceMinor));
  const previousTotal = sumMinor(previousPurchases.map((purchase) => purchase.totalPriceMinor));
  // Keep the device home-screen widget in step with the dashboard; the two
  // Settings switches only decide which sections it prints.
  useHomeWidget({
    now,
    spendingMinor: monthTotal,
    savingsMinor: savings.totalMinor,
    zakatMinor: zakat.currentCycle?.remainingMinor ?? zakat.breakdown.totalZakatDueMinor,
  });
  const change = percentChange(monthTotal, previousTotal);
  const changeColor =
    change === undefined || change === 0
      ? palette.textMuted
      : change > 0
        ? palette.danger
        : palette.success;

  const categoryById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  );
  const categoryRows = useMemo(
    () =>
      topCategoryTotals(purchases, 3).flatMap(({ categoryId, totalMinor }) => {
        const category = categoryById.get(categoryId);
        if (!category) return [];
        return [
          {
            key: categoryId,
            name: categoryName(category, language),
            totalMinor,
            color: category.color,
          },
        ];
      }),
    [purchases, categoryById, language],
  );
  const shownCategoryMinor = categoryRows.reduce((total, row) => total + row.totalMinor, 0);
  const otherCategoryMinor = Math.max(0, monthTotal - shownCategoryMinor);

  const trendPoints = useMemo(() => {
    const totals = new Map(
      aggregateByMonth(trendPurchases).map((row) => [row.key, row.totalMinor]),
    );
    return monthKeysBack(6, new Date(thisYear, thisMonth - 1, 15)).map((key) => ({
      key,
      year: Number(key.slice(0, 4)),
      month: Number(key.slice(5, 7)),
      totalMinor: totals.get(key) ?? 0,
    }));
  }, [trendPurchases, thisYear, thisMonth]);

  const openDue = useCallback((due: Due) => {
    router.push(dueDetailHref(due.id));
  }, []);

  const openList = useCallback((list: ShoppingList) => {
    router.push({ pathname: '/list/[id]', params: { id: list.id } });
  }, []);

  const quickActions = useMemo<QuickAction[]>(
    () => [
      {
        key: 'new-list',
        label: t.createList,
        icon: 'add-circle-outline',
        tint: COLORS.emerald,
        onPress: () => router.push('/list/create'),
      },
      {
        key: 'quick-add',
        label: t.quickAdd,
        icon: 'sparkles-outline',
        tint: COLORS.violet,
        onPress: () => router.push('/(tabs)/quick-add'),
      },
      {
        key: 'products',
        label: t.products,
        icon: 'basket-outline',
        tint: COLORS.blue,
        onPress: () => router.push('/(tabs)/product'),
      },
      {
        key: 'expenses',
        label: t.expenses,
        icon: 'stats-chart-outline',
        tint: COLORS.orange,
        onPress: () => router.push('/(tabs)/expenses'),
      },
    ],
    [t.createList, t.expenses, t.products, t.quickAdd],
  );

  const firstName = session?.displayName?.trim() || t.yourName;
  const initial = firstName.slice(0, 1).toUpperCase();

  return (
    <Screen testID="home-screen">
      <View className="mb-5 flex-row items-center justify-between gap-3">
        <View className="min-w-0 flex-1 flex-row items-center gap-3">
          <View
            className="h-11 w-11 items-center justify-center rounded-full"
            style={{ backgroundColor: `${palette.primary}1A` }}
          >
            <AppText variant="heading" style={{ color: palette.primary }}>
              {initial}
            </AppText>
          </View>
          <View className="min-w-0 flex-1">
            <AppText variant="caption" muted numberOfLines={1}>
              {`${t.homeGreeting},`}
            </AppText>
            <AppText variant="heading" numberOfLines={1}>
              {firstName}
            </AppText>
          </View>
        </View>
        <View className="flex-row items-center gap-1">
          <DrawerMenuButton />
          <IconButton
            icon={hideAmounts ? 'eye-off-outline' : 'eye-outline'}
            label={hideAmounts ? t.showAmounts : t.hideAmounts}
            onPress={toggleHideAmounts}
            testID="toggle-amounts-button"
          />
          <IconButton
            icon="settings-outline"
            label={t.settings}
            onPress={() => router.push('/(tabs)/settings')}
          />
        </View>
      </View>

      <Card variant="accent" className="mb-4">
        <View className="flex-row items-start justify-between gap-3">
          <View className="min-w-0 flex-1">
            <AppText variant="label" accent>
              {t.spentThisMonth}
            </AppText>
            <AppText
              variant="display"
              className="mt-1.5"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
            >
              {hideAmounts ? MASKED_AMOUNT : formatMoney(monthTotal, currency)}
            </AppText>
            <View className="mt-2 flex-row flex-wrap items-center gap-2">
              {change !== undefined ? (
                <View
                  className="flex-row items-center gap-1 rounded-full px-2 py-0.5"
                  style={{ backgroundColor: `${changeColor}16` }}
                >
                  <Ionicons
                    name={change >= 0 ? 'trending-up' : 'trending-down'}
                    size={13}
                    color={changeColor}
                  />
                  <AppText
                    variant="caption"
                    className="text-[12px] font-semibold"
                    style={{ color: changeColor }}
                  >
                    {hideAmounts
                      ? MASKED_AMOUNT
                      : `${change >= 0 ? '+' : ''}${change.toFixed(1)}%`}
                  </AppText>
                </View>
              ) : null}
              <AppText variant="caption" muted>
                {`${t.expenseCount}: ${purchases.length}`}
              </AppText>
            </View>
          </View>
          <IconBadge icon="wallet-outline" color={palette.primary} size="xl" />
        </View>
      </Card>

      <View className="mb-5 flex-row gap-2">
        {quickActions.map((action) => (
          <QuickActionTile key={action.key} action={action} />
        ))}
      </View>

      <View className="mb-5 flex flex-row flex-nowrap gap-2">
        <View className="flex-1">
          <StatTile
            size="lg"
            icon="list-outline"
            label={t.activeLists}
            value={String(lists.length)}
            tint={COLORS.emerald}
            onPress={() => router.push('/(tabs)/list')}
            testID="home-lists"
          />
        </View>
        <View className="flex-1">
          <StatTile
            size="lg"
            icon="basket-outline"
            label={t.itemsRemaining}
            value={String(pendingItems)}
            tint={pendingItems > 0 ? palette.warning : palette.success}
            onPress={() => router.push('/(tabs)/list')}
            testID="home-items-left"
          />
        </View>
        <View className="flex-1">
          <StatTile
            size="lg"
            icon="receipt-outline"
            label={t.expenseCount}
            value={String(purchases.length)}
            tint={COLORS.indigo}
            onPress={() => router.push('/(tabs)/expenses')}
            testID="home-expenses"
          />
        </View>
      </View>

      {homeShowTrend ? (
        <HomeSpendingTrend
          points={trendPoints}
          onViewAll={() => router.push('/(tabs)/expenses')}
        />
      ) : null}

      {homeShowCategory ? (
        <HomeCategoryWidget
          rows={categoryRows}
          totalMinor={monthTotal}
          otherMinor={otherCategoryMinor}
          onViewAll={() => router.push('/(tabs)/expenses')}
        />
      ) : null}

      <Card
        className="mb-3"
        tint={COLORS.golden}
        onPress={() => router.push('/(tabs)/savings')}
        testID="home-savings"
      >
        <View className="flex-row items-center gap-3">
          <IconBadge icon="wallet-outline" color={COLORS.golden} size="lg" />
          <View className="min-w-0 flex-1">
            <AppText variant="caption" muted className="text-[11px]">
              {t.totalSavings}
            </AppText>
            <AppText
              variant="heading"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
            >
              {hideAmounts ? MASKED_AMOUNT : formatMoney(savings.totalMinor, currency)}
            </AppText>
            <AppText variant="caption" muted className="text-[11px]" numberOfLines={1}>
              {savings.count === 0
                ? t.noSavingsHint
                : hideAmounts
                  ? t.amountsHidden
                  : savings.currencies
                      .map((entry) => formatMoneyCompact(entry.totalMinor, entry.currency))
                      .join(' · ')}
            </AppText>
          </View>
          <Ionicons
            name={language === 'ar' ? 'chevron-back' : 'chevron-forward'}
            size={17}
            color={palette.textMuted}
          />
        </View>
      </Card>

      <Card
        className="mb-6"
        tint={COLORS.violet}
        onPress={() => router.push('/(tabs)/zakat')}
        testID="home-zakat"
      >
        <View className="flex-row items-center gap-3">
          <IconBadge icon="moon-outline" color={COLORS.violet} size="lg" />
          <View className="min-w-0 flex-1">
            <AppText variant="caption" muted className="text-[11px]">
              {zt.zakat}
            </AppText>
            <AppText
              variant="heading"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
            >
              {hideAmounts
                ? MASKED_AMOUNT
                : formatMoney(
                    zakat.currentCycle?.remainingMinor ?? zakat.breakdown.totalZakatDueMinor,
                    currency,
                  )}
            </AppText>
            <AppText variant="caption" muted className="text-[11px]" numberOfLines={1}>
              {zakat.currentCycle ? zt.remaining : zt.noCurrentCycleHint}
            </AppText>
          </View>
          <Ionicons
            name={language === 'ar' ? 'chevron-back' : 'chevron-forward'}
            size={17}
            color={palette.textMuted}
          />
        </View>
      </Card>

      {homeShowDues ? (
        <HomeDuesWidget
          dues={dues}
          onOpenDue={openDue}
          onViewAll={() => router.push('/(tabs)/dues')}
        />
      ) : null}

      <SectionHeader
        title={t.activeLists}
        icon="list-outline"
        tint={COLORS.emerald}
        actionLabel={t.viewAll}
        onAction={() => router.push('/(tabs)/list')}
        className="mb-3"
      />
      {listsLoading ? (
        <Card className="mb-6" tint={COLORS.emerald}>
          <StatePanel kind="loading" title={t.loading} />
        </Card>
      ) : lists.length === 0 ? (
        <Card className="mb-6" tint={COLORS.emerald}>
          <View className="items-center px-2 py-3">
            <IconBadge icon="cart-outline" color={COLORS.emerald} size="xl" />
            <AppText variant="heading" className="mt-3 text-center">
              {t.noActiveLists}
            </AppText>
            <AppText variant="caption" muted className="mt-1 text-center">
              {t.noActiveListsHint}
            </AppText>
            <PrimaryButton
              label={t.createList}
              size="sm"
              icon="add"
              className="mt-4"
              onPress={() => router.push('/list/create')}
            />
          </View>
        </Card>
      ) : (
        <View className="mb-4">
          {lists.slice(0, 2).map((list) => (
            <ShoppingListCard key={list.id} list={list} onPress={openList} />
          ))}
        </View>
      )}

      <SectionHeader
        title={t.recentPurchases}
        icon="cart-outline"
        tint={COLORS.teal}
        actionLabel={recentPurchases.length > 0 ? t.viewAll : undefined}
        onAction={recentPurchases.length > 0 ? () => router.push('/(tabs)/expenses') : undefined}
        className="mb-3"
      />
      {recentPurchases.length === 0 ? (
        <Card className="mb-6" tint={COLORS.teal}>
          <AppText variant="caption" muted>
            {t.noRecentPurchases}
          </AppText>
          <AppText variant="caption" muted className="mt-1 text-[12px]">
            {t.recentPurchasesHint}
          </AppText>
        </Card>
      ) : (
        <Card padded={false} className="mb-6" tint={COLORS.teal}>
          {recentPurchases.map((purchase, index) => {
            const product = purchase.productId ? productById.get(purchase.productId) : undefined;
            const name = product
              ? productDisplayName(product, language)
              : purchase.productNameSnapshot;
            const content = (
              <View
                className={`flex-row items-center gap-3 px-4 py-3 ${
                  index > 0 ? 'border-t' : ''
                }`}
                style={index > 0 ? { borderTopColor: palette.border } : undefined}
              >
                <IconBadge icon="receipt-outline" color={COLORS.teal} size="sm" />
                <View className="min-w-0 flex-1">
                  <AppText variant="caption" className="font-medium" numberOfLines={1}>
                    {name}
                  </AppText>
                  <AppText variant="caption" muted className="text-[11px]">
                    {`${purchase.quantity} ${unitLabel(purchase.unit, purchase.customUnit, language)} · ${formatDate(purchase.purchasedAt)}`}
                  </AppText>
                </View>
                <AppText variant="caption" className="shrink-0 font-semibold">
                  {hideAmounts ? MASKED_AMOUNT : formatMoney(purchase.totalPriceMinor, currency)}
                </AppText>
              </View>
            );

            return purchase.productId ? (
              <Pressable
                key={purchase.id}
                accessibilityRole="button"
                accessibilityLabel={name}
                onPress={() =>
                  router.push({ pathname: '/product/[id]', params: { id: purchase.productId! } })
                }
                className="active:opacity-70"
              >
                {content}
              </Pressable>
            ) : (
              <View key={purchase.id}>{content}</View>
            );
          })}
        </Card>
      )}

      <SectionHeader
        title={t.recentlyUsed}
        icon="basket-outline"
        tint={COLORS.purple}
        actionLabel={t.viewAll}
        onAction={() => router.push('/(tabs)/product')}
        className="mb-3"
      />
      {recentProducts.length === 0 ? (
        <Card className="mb-6" tint={COLORS.purple}>
          <AppText variant="caption" muted>
            {t.noProductsHint}
          </AppText>
        </Card>
      ) : (
        <View className="mb-6 flex-row flex-wrap gap-2">
          {recentProducts.map((product) => (
            <Pressable
              key={product.id}
              accessibilityRole="button"
              accessibilityLabel={productDisplayName(product, language)}
              onPress={() =>
                router.push({ pathname: '/product/[id]', params: { id: product.id } })
              }
              className="max-w-[48%] flex-row items-center gap-2 rounded-full border px-3 py-2 active:opacity-70"
              style={{
                borderColor: `${COLORS.purple}3D`,
                backgroundColor: `${COLORS.purple}0D`,
              }}
            >
              <Ionicons name="basket-outline" size={14} color={COLORS.purple} />
              <AppText variant="caption" numberOfLines={1} className="text-[12px]">
                {productDisplayName(product, language)}
              </AppText>
            </Pressable>
          ))}
        </View>
      )}

      <SectionHeader
        title={t.householdActivity}
        icon="time-outline"
        tint={COLORS.indigo}
        className="mb-3"
      />
      {entries.length === 0 ? (
        <StatePanel kind="empty" title={t.noActivity} message={t.activityHint} />
      ) : (
        <Card padded={false} tint={COLORS.indigo}>
          {entries.map((entry, index) => (
            <ActivityRow
              key={entry.id}
              entry={entry}
              tint={COLORS.indigo}
              divided={index > 0}
              onPress={
                entry.entityType === 'shoppingList'
                  ? () =>
                      router.push({
                        pathname: '/list/[id]',
                        params: { id: entry.entityId },
                      })
                  : undefined
              }
            />
          ))}
        </Card>
      )}
    </Screen>
  );
}
