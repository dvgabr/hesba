import { Suspense } from 'react';

import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { AppText, BackToHomeButton, Card, CategoryIcon, DetailRow, PrimaryButton, Screen, ScreenHeader, SectionHeader, StatePanel } from '@/components/common';
import { ChartFallback, PriceLineChart } from '@/components/charts/lazy';
import { useCategories } from '@/features/categories/useCategories';
import { categoryName } from '@/features/categories/repository';
import { useProductPurchases } from '@/features/purchases/useProductPurchases';
import { productDisplayName } from '@/features/products/productMatching';
import { useProducts } from '@/features/products/useProducts';
import { useLanguage, useStrings } from '@/hooks/useStrings';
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
  const { purchases, loading: purchasesLoading, error: purchasesError } = useProductPurchases(householdId, id);
  const product = products.find((entry) => entry.id === id);
  const category = categories.find((entry) => entry.id === product?.categoryId);
  const alternateName = product
    ? (language === 'ar' ? product.nameEn : product.nameAr)
    : undefined;
  const money = (minor: number) => formatMoney(minor, currency);

  const statistics = calculatePriceStatistics(
    purchases.map((purchase) => ({
      purchasedAt: purchase.purchasedAt,
      totalPriceMinor: purchase.totalPriceMinor,
      quantity: purchase.quantity,
      unit: purchase.unit,
      storeName: purchase.storeName,
    })),
  );
  const chartValues = statistics.points
    .map((point) => point.canonicalUnitPriceMinor ?? point.unitPriceMinor)
    .filter((value): value is number => value !== undefined);

  if (!id || !householdId) {
    return <Screen><BackToHomeButton /><StatePanel kind="error" title={t.somethingWrong} message={t.setupRequired} /></Screen>;
  }
  if (loading || purchasesLoading) return <Screen><BackToHomeButton /><StatePanel kind="loading" title={t.loading} /></Screen>;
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

  return (
    <Screen testID="product-detail-screen">
      <BackToHomeButton />
      <ScreenHeader
        title={productDisplayName(product, language)}
        subtitle={[
          category ? categoryName(category, language) : null,
          unitLabel(product.defaultUnit, product.customUnit, language),
        ].filter(Boolean).join(' · ')}
        action={category ? <CategoryIcon icon={category.icon} color={category.color} size={44} /> : undefined}
      />
      {alternateName && alternateName !== productDisplayName(product, language) ? (
        <AppText
          variant="caption"
          muted
          className="-mt-3 mb-4"
          style={{ writingDirection: language === 'ar' ? 'ltr' : 'rtl' }}
        >
          {alternateName}
        </AppText>
      ) : null}

      <Card className="mb-5 gap-2">
        <DetailRow
          label={t.lastPrice}
          value={product.lastKnownPriceMinor === undefined ? t.priceNotSet : money(product.lastKnownPriceMinor)}
          emphasized
        />
        <DetailRow
          label={t.lastPurchased}
          value={product.lastPurchasedAt ? formatDate(product.lastPurchasedAt) : t.never}
        />
        <DetailRow label={t.purchased} value={`${product.purchaseCount} ${t.timesPurchased}`} />
      </Card>

      <PrimaryButton
        label={t.addToList}
        onPress={() => router.push({ pathname: '/product/add-to-list', params: { productId: product.id } })}
        testID="product-add-to-list-button"
      />

      <SectionHeader title={t.priceHistory} icon="receipt-outline" className="mb-3 mt-7" />
      {statistics.count === 0 ? (
        <StatePanel kind="empty" title={t.noPriceHistory} message={t.noProductsHint} />
      ) : (
        <View>
          <Card className="mb-4">
            <Suspense fallback={<ChartFallback height={140} />}>
              <PriceLineChart values={chartValues} testID="product-price-chart" />
            </Suspense>
            <View className="flex-row justify-between">
              <AppText variant="caption" muted>{t.lowestPrice}</AppText>
              <AppText variant="caption">{money(statistics.lowestMinor ?? 0)}</AppText>
            </View>
            <View className="mt-2 flex-row justify-between">
              <AppText variant="caption" muted>{t.highestPrice}</AppText>
              <AppText variant="caption">{money(statistics.highestMinor ?? 0)}</AppText>
            </View>
            <View className="mt-2 flex-row justify-between">
              <AppText variant="caption" muted>{t.averagePrice}</AppText>
              <AppText variant="caption">{money(statistics.averageMinor ?? 0)}</AppText>
            </View>
            <View className="mt-2 flex-row justify-between">
              <AppText variant="caption" muted>{t.totalSpent}</AppText>
              <AppText variant="caption" className="font-semibold">{money(statistics.totalSpentMinor)}</AppText>
            </View>
            {statistics.changePercent !== undefined ? (
              <View className="mt-2 flex-row justify-between">
                <AppText variant="caption" muted>{t.priceChange}</AppText>
                <AppText variant="caption">{`${statistics.changePercent.toFixed(1)}%`}</AppText>
              </View>
            ) : null}
          </Card>

          {purchases.map((purchase) => (
            <Card key={purchase.id} className="mb-3">
              <View className="flex-row justify-between gap-3">
                <AppText variant="caption">{formatDate(purchase.purchasedAt)}</AppText>
                <AppText variant="caption" className="font-semibold">{money(purchase.totalPriceMinor)}</AppText>
              </View>
              <View className="mt-2 flex-row justify-between">
                <AppText variant="caption" muted>
                  {`${purchase.quantity} ${unitLabel(purchase.unit, purchase.customUnit, language)}`}
                </AppText>
                <AppText variant="caption" muted>
                  {purchase.unitPriceMinor !== undefined
                    ? `${t.unitPrice}: ${money(purchase.unitPriceMinor)}`
                    : ''}
                </AppText>
              </View>
              {purchase.storeName ? (
                <AppText variant="caption" muted className="mt-2">
                  {`${t.storeName}: ${purchase.storeName}`}
                </AppText>
              ) : null}
              {purchase.correctedAt !== undefined && purchase.previousTotalPriceMinor !== undefined ? (
                <AppText variant="caption" muted className="mt-2">
                  {`${t.correctedFrom} ${
                    purchase.previousUnitPriceMinor !== undefined && purchase.unitPriceMinor !== undefined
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
