import { Suspense, useMemo } from 'react';

import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import {
  AppText,
  BackToHomeButton,
  Card,
  CategoryIcon,
  DetailRow,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SectionHeader,
  SkeletonList,
  StatTile,
  StatePanel,
} from '@/components/common';
import { ChartFallback, PriceLineChart } from '@/components/charts/lazy';
import { useCategories } from '@/features/categories/useCategories';
import { categoryName } from '@/features/categories/repository';
import { useProductPurchases } from '@/features/purchases/useProductPurchases';
import { productDisplayName } from '@/features/products/productMatching';
import { useProducts } from '@/features/products/useProducts';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import { COLORS } from '@/theme';
import { unitLabel } from '@/constants/units';
import { formatDate } from '@/utils/dates';
import { formatMoney } from '@/utils/money';
import { calculatePriceStatistics } from '@/utils/prices';
import { paramValue } from '@/utils/params';
import { usePreferencesStore } from '@/store/preferences';
import { useSessionStore } from '@/store/session';

export default function ProductDetailScreen() {
  const t = useStrings();
  const language = useLanguage();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = paramValue(params.id);
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const currency = usePreferencesStore((state) => state.currency);
  const { products, loading, error } = useProducts(householdId);
  const { categories } = useCategories(householdId);
  const { purchases, loading: purchasesLoading, error: purchasesError } = useProductPurchases(
    householdId,
    id,
  );

  const product = useMemo(() => products.find((entry) => entry.id === id), [products, id]);
  const category = useMemo(
    () => categories.find((entry) => entry.id === product?.categoryId),
    [categories, product?.categoryId],
  );
  const alternateName = product ? (language === 'ar' ? product.nameEn : product.nameAr) : undefined;
  const money = (minor: number) => formatMoney(minor, currency);

  const statistics = useMemo(
    () =>
      calculatePriceStatistics(
        purchases.map((purchase) => ({
          purchasedAt: purchase.purchasedAt,
          totalPriceMinor: purchase.totalPriceMinor,
          quantity: purchase.quantity,
          unit: purchase.unit,
          storeName: purchase.storeName,
        })),
      ),
    [purchases],
  );
  const chartValues = useMemo(
    () =>
      statistics.points
        .map((point) => point.canonicalUnitPriceMinor ?? point.unitPriceMinor)
        .filter((value): value is number => value !== undefined),
    [statistics.points],
  );

  if (!id || !householdId) {
    return (
      <Screen>
        <BackToHomeButton />
        <StatePanel kind="error" title={t.somethingWrong} message={t.setupRequired} />
      </Screen>
    );
  }
  if (loading || purchasesLoading) {
    return (
      <Screen>
        <BackToHomeButton />
        <SkeletonList count={3} />
      </Screen>
    );
  }
  if (error || purchasesError || !product) {
    return (
      <Screen>
        <BackToHomeButton />
        <StatePanel
          kind="error"
          title={t.somethingWrong}
          message={error ?? purchasesError ?? t.noProducts}
        />
      </Screen>
    );
  }

  const displayName = productDisplayName(product, language);

  return (
    <Screen
      testID="product-detail-screen"
      footer={
        <PrimaryButton
          label={t.addToList}
          icon="add"
          onPress={() =>
            router.push({ pathname: '/product/add-to-list', params: { productId: product.id } })
          }
          testID="product-add-to-list-button"
        />
      }
    >
      <BackToHomeButton />
      <ScreenHeader
        title={displayName}
        subtitle={[
          category ? categoryName(category, language) : null,
          unitLabel(product.defaultUnit, product.customUnit, language),
        ]
          .filter(Boolean)
          .join(' · ')}
        eyebrow={t.products}
        action={category ? <CategoryIcon icon={category.icon} color={category.color} size={44} /> : undefined}
      />
      {alternateName && alternateName !== displayName ? (
        <AppText
          variant="caption"
          muted
          className="-mt-3 mb-4"
          style={{ writingDirection: language === 'ar' ? 'ltr' : 'rtl' }}
        >
          {alternateName}
        </AppText>
      ) : null}

      <View className="mb-4 flex-row gap-2">
        <View className="flex-1">
          <StatTile
            icon="pricetag-outline"
            label={t.lastPrice}
            value={
              product.lastKnownPriceMinor === undefined
                ? t.notSet
                : money(product.lastKnownPriceMinor)
            }
            hint={product.lastPurchasedAt ? formatDate(product.lastPurchasedAt) : t.never}
            tint={category?.color}
          />
        </View>
        <View className="flex-1">
          <StatTile
            icon="repeat-outline"
            label={t.purchased}
            value={String(product.purchaseCount)}
            hint={t.timesPurchased}
            tint={COLORS.teal}
          />
        </View>
      </View>

      <SectionHeader title={t.priceHistory} icon="receipt-outline" className="mb-3 mt-2" />
      {statistics.count === 0 ? (
        <StatePanel
          kind="empty"
          icon="trending-up-outline"
          title={t.noPriceHistory}
          message={t.recentPurchasesHint}
        />
      ) : (
        <View>
          <Card className="mb-4" tint={COLORS.amber}>
            <Suspense fallback={<ChartFallback height={140} />}>
              <PriceLineChart values={chartValues} testID="product-price-chart" />
            </Suspense>
            <View className="mt-2 gap-1.5">
              <DetailRow label={t.lowestPrice} value={money(statistics.lowestMinor ?? 0)} />
              <DetailRow label={t.highestPrice} value={money(statistics.highestMinor ?? 0)} />
              <DetailRow label={t.averagePrice} value={money(statistics.averageMinor ?? 0)} />
              <DetailRow
                label={t.totalSpent}
                value={money(statistics.totalSpentMinor)}
                emphasized
              />
              {statistics.changePercent !== undefined ? (
                <DetailRow
                  label={t.priceChange}
                  value={`${statistics.changePercent.toFixed(1)}%`}
                />
              ) : null}
            </View>
          </Card>

          <AppText variant="label" muted className="mb-2 ms-1">
            {t.recentPurchases}
          </AppText>
          {purchases.map((purchase) => (
            <Card key={purchase.id} className="mb-2.5">
              <View className="flex-row items-center justify-between gap-3">
                <View className="min-w-0 flex-1">
                  <AppText variant="caption" className="font-medium">
                    {formatDate(purchase.purchasedAt)}
                  </AppText>
                  <AppText variant="caption" muted className="mt-0.5 text-[12px]">
                    {`${purchase.quantity} ${unitLabel(purchase.unit, purchase.customUnit, language)}`}
                    {purchase.storeName ? ` · ${purchase.storeName}` : ''}
                  </AppText>
                </View>
                <View className="items-end">
                  <AppText variant="heading" className="text-[16px]">
                    {money(purchase.totalPriceMinor)}
                  </AppText>
                  <AppText variant="caption" muted className="text-[11px]">
                    {purchase.unitPriceMinor !== undefined
                      ? `${t.unitPrice}: ${money(purchase.unitPriceMinor)}`
                      : ''}
                  </AppText>
                </View>
              </View>
              {purchase.correctedAt !== undefined && purchase.previousTotalPriceMinor !== undefined ? (
                <AppText variant="caption" muted className="mt-2 text-[11px]">
                  {`${t.correctedFrom} ${
                    purchase.previousUnitPriceMinor !== undefined &&
                    purchase.unitPriceMinor !== undefined
                      ? `${money(purchase.previousUnitPriceMinor)} → ${money(purchase.unitPriceMinor)}`
                      : `${money(purchase.previousTotalPriceMinor)} → ${money(purchase.totalPriceMinor)}`
                  } · ${formatDate(purchase.correctedAt)}`}
                </AppText>
              ) : null}
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
