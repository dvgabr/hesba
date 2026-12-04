import { useCallback, useMemo } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import {
  AppText,
  Card,
  DrawerMenuButton,
  IconButton,
  PrimaryButton,
  Screen,
  SectionHeader,
  StatTile,
  StatePanel,
} from '@/components/common';
import { ShoppingListCard } from '@/components/shopping';
import { productDisplayName, suggestProducts } from '@/features/products/productMatching';
import { useProducts } from '@/features/products/useProducts';
import { useMonthlyPurchases } from '@/features/purchases/useMonthlyPurchases';
import { useRecentPurchases } from '@/features/purchases/useRecentPurchases';
import { useSavings } from '@/features/savings/useSavings';
import { useShoppingLists } from '@/features/shopping-lists/useShoppingLists';
import { useRecentActivity } from '@/features/activity/useRecentActivity';
import { useRates } from '@/hooks/useRates';
import { useStrings, useLanguage } from '@/hooks/useStrings';
import { useAppTheme } from '@/hooks/useAppTheme';
import { COLORS } from '@/theme';
import { unitLabel } from '@/constants/units';
import { activityLabel } from '@/utils/activity';
import { formatDate, previousMonth } from '@/utils/dates';
import {
  MASKED_AMOUNT,
  formatMoney,
  formatMoneyCompact,
  percentChange,
  sumMinor,
} from '@/utils/money';
import { savingsValuation } from '@/utils/savings';
import type { ShoppingList } from '@/types';
import { usePreferencesStore } from '@/store/preferences';
import { useSessionStore } from '@/store/session';

export default function HomeScreen() {
  const t = useStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const session = useSessionStore((state) => state.session);
  const currency = usePreferencesStore((state) => state.currency);
  const hideAmounts = usePreferencesStore((state) => state.hideAmounts);
  const toggleHideAmounts = usePreferencesStore((state) => state.toggleHideAmounts);
  const householdId = session?.householdId ?? null;

  const now = useMemo(() => new Date(), []);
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
  const { rates } = useRates();
  const savings = useMemo(
    () => savingsValuation(savingsAssets, currency, rates),
    [savingsAssets, currency, rates],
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
  const change = percentChange(monthTotal, previousTotal);
  const changeColor =
    change === undefined || change === 0
      ? palette.textMuted
      : change > 0
        ? palette.danger
        : palette.success;

  const openList = useCallback((list: ShoppingList) => {
    router.push({ pathname: '/list/[id]', params: { id: list.id } });
  }, []);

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

      <Card variant="accent" className="mb-5">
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
                  <AppText variant="caption" className="text-[12px] font-semibold" style={{ color: changeColor }}>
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
          <View
            className="h-12 w-12 items-center justify-center rounded-2xl"
            style={{ backgroundColor: `${palette.primary}1A` }}
          >
            <Ionicons name="wallet-outline" size={22} color={palette.primary} />
          </View>
        </View>

        <View className="mt-4 flex-row gap-2">
          <View className="flex-1">
            <PrimaryButton
              label={t.createList}
              icon="add"
              size="sm"
              onPress={() => router.push('/list/create')}
            />
          </View>
          <View className="flex-1">
            <PrimaryButton
              label={t.viewAll}
              variant="secondary"
              size="sm"
              icon="stats-chart-outline"
              onPress={() => router.push('/(tabs)/expenses')}
            />
          </View>
        </View>
      </Card>

      <View className="mb-6 flex flex-row flex-nowrap gap-2">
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

      <Card
        className="mb-6"
        tint={COLORS.golden}
        onPress={() => router.push('/(tabs)/savings')}
        testID="home-savings"
      >
        <View className="flex-row items-center gap-3">
          <View
            className="h-11 w-11 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: `${COLORS.golden}1A` }}
          >
            <Ionicons name="wallet-outline" size={20} color={COLORS.golden} />
          </View>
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
            <View
              className="mb-3 h-12 w-12 items-center justify-center rounded-2xl"
              style={{ backgroundColor: `${COLORS.emerald}16` }}
            >
              <Ionicons name="cart-outline" size={22} color={COLORS.emerald} />
            </View>
            <AppText variant="heading" className="text-center">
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
            return (
              <View
                key={purchase.id}
                className="flex-row items-center gap-3 px-4 py-3"
                style={
                  index > 0
                    ? { borderTopWidth: 1, borderTopColor: palette.border }
                    : undefined
                }
              >
                <View
                  className="h-9 w-9 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${COLORS.teal}12` }}
                >
                  <Ionicons name="receipt-outline" size={16} color={COLORS.teal} />
                </View>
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
            <View
              key={entry.id}
              className="flex-row items-center gap-3 px-4 py-3"
              style={
                index > 0 ? { borderTopWidth: 1, borderTopColor: palette.border } : undefined
              }
            >
              <View className="h-2 w-2 rounded-full" style={{ backgroundColor: COLORS.indigo }} />
              <AppText variant="caption" className="min-w-0 flex-1" numberOfLines={2}>
                {activityLabel(entry, t)}
              </AppText>
              <AppText variant="caption" muted className="text-[11px]">
                {formatDate(entry.createdAt)}
              </AppText>
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}
