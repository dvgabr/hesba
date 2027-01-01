import { Suspense, useMemo } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { Alert } from '@/components/common/Alert';

import {
  AppText,
  BackToHomeButton,
  Card,
  CategoryIcon,
  DetailRow,
  IconBadge,
  IconButton,
  PrimaryButton,
  Screen,
  SectionHeader,
  SkeletonList,
  StatTile,
  StatePanel,
} from '@/components/common';
import { ChartFallback, PriceLineChart } from '@/components/charts/lazy';
import { NoteImageGallery } from '@/components/notes';
import { ProductImage } from '@/components/products/ProductImage';
import { useCategories } from '@/features/categories/useCategories';
import { categoryName } from '@/features/categories/repository';
import { useProductPurchases } from '@/features/purchases/useProductPurchases';
import { productDisplayName } from '@/features/products/productMatching';
import { useProducts } from '@/features/products/useProducts';
import { archiveProduct, deleteProduct, selectProductDependents } from '@/features/products/repository';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { friendlyError } from '@/services/errors';
import { deleteNoteImageFiles } from '@/services/local/noteImages';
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
  const { palette } = useAppTheme();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = paramValue(params.id);
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const currency = usePreferencesStore((state) => state.currency);
  const uid = useSessionStore((state) => state.session?.uid ?? '');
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
  const { data: dependents } = useLocalQuery(
    `product/dependents/${id ?? ''}`,
    (data) => selectProductDependents(data, id ?? ''),
    ['products', 'items', 'purchases'],
  );

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/product'));
  const failed = (cause: unknown) => Alert.alert(t.somethingWrong, friendlyError(cause, t.saveError));
  const askDelete = () => {
    if (!id || !householdId || !dependents) return;
    if (dependents.purchases > 0 || dependents.confirmedRows > 0) {
      Alert.alert(t.deleteProduct, t.productHasHistory, [
        { text: t.cancel, style: 'cancel' },
        {
          text: t.archiveProduct,
          onPress: () => {
            archiveProduct(householdId, id).then(() => {
              Alert.alert(t.archiveProduct, t.productArchivedHint);
              leave();
            }, failed);
          },
        },
      ]);
      return;
    }
    const rows = dependents.pendingRows > 0
      ? `\n${t.confirmDeleteProductRows.replace('{count}', String(dependents.pendingRows))}`
      : '';
    Alert.alert(t.deleteProduct, `${t.confirmDeleteProduct}${rows}`, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.deleteProduct,
        style: 'destructive',
        onPress: () => {
          deleteProduct(householdId, uid, id).then((result) => {
            // The product row is committed first; only then are the pictures it
            // named deleted, so a failed delete cannot leave a note pointing at
            // files that are already gone.
            if (result.removedProductImage) deleteNoteImageFiles([result.removedProductImage]);
            leave();
          }, failed);
        },
      },
    ]);
  };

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
  const accent = category?.color ?? palette.primary;
  const unit = unitLabel(product.defaultUnit, product.customUnit, language);
  const changePercent = statistics.changePercent;
  const changeColor =
    changePercent === undefined || Math.abs(changePercent) < 0.05
      ? palette.textMuted
      : changePercent > 0
        ? palette.danger
        : palette.success;
  const changeIcon =
    changePercent === undefined || Math.abs(changePercent) < 0.05
      ? 'remove-outline'
      : changePercent > 0
        ? 'trending-up-outline'
        : 'trending-down-outline';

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

      <Card className="mb-4" tint={category?.color} testID="product-hero-card">
        <View className="flex-row items-start gap-4">
          {product.imageFileName ? (
            <ProductImage
              fileName={product.imageFileName}
              size={96}
              rounded="xl"
              testID="product-image"
            />
          ) : category ? (
            <CategoryIcon icon={category.icon} color={category.color} size={96} />
          ) : (
            <View
              className="h-24 w-24 items-center justify-center rounded-2xl"
              style={{ backgroundColor: palette.surfaceMuted }}
            >
              <Ionicons name="basket-outline" size={40} color={palette.textMuted} />
            </View>
          )}

          <View className="min-w-0 flex-1">
            {category ? (
              <AppText
                variant="label"
                className="mb-1 text-[10px]"
                style={{ color: category.color }}
                numberOfLines={1}
              >
                {categoryName(category, language)}
              </AppText>
            ) : null}
            <AppText variant="title" className="text-[22px] leading-[28px]" numberOfLines={3}>
              {displayName}
            </AppText>
            {alternateName && alternateName !== displayName ? (
              <AppText
                variant="caption"
                muted
                className="mt-1 text-[12px]"
                style={{ writingDirection: language === 'ar' ? 'ltr' : 'rtl' }}
                numberOfLines={2}
              >
                {alternateName}
              </AppText>
            ) : null}

            <View className="mt-2.5 flex-row flex-wrap items-center gap-1.5">
              <View
                className="flex-row items-center gap-1 rounded-full px-2.5 py-1"
                style={{ backgroundColor: palette.surfaceMuted }}
              >
                <Ionicons name="cube-outline" size={12} color={palette.textMuted} />
                <AppText variant="caption" muted className="text-[12px]">
                  {unit}
                </AppText>
              </View>
              {product.isFavorite ? (
                <View
                  className="flex-row items-center gap-1 rounded-full px-2.5 py-1"
                  style={{ backgroundColor: `${palette.warning}18` }}
                >
                  <Ionicons name="star" size={12} color={palette.warning} />
                  <AppText
                    variant="caption"
                    className="text-[12px] font-medium"
                    style={{ color: palette.warning }}
                  >
                    {t.favoriteProduct}
                  </AppText>
                </View>
              ) : null}
              {product.isActive === false ? (
                <View
                  className="flex-row items-center gap-1 rounded-full px-2.5 py-1"
                  style={{ backgroundColor: palette.surfaceMuted }}
                >
                  <Ionicons name="archive-outline" size={12} color={palette.textMuted} />
                  <AppText variant="caption" muted className="text-[12px]">
                    {t.productArchivedBadge}
                  </AppText>
                </View>
              ) : null}
            </View>
          </View>
        </View>

        {product.synonyms && product.synonyms.length > 0 ? (
          <View className="mt-4" testID="product-synonyms">
            <AppText variant="label" muted className="mb-1.5 text-[10px]">
              {t.productSynonyms}
            </AppText>
            <View className="flex-row flex-wrap gap-1.5">
              {product.synonyms.map((synonym, index) => (
                <View
                  key={`${synonym}-${index}`}
                  className="rounded-full px-2.5 py-1"
                  style={{ backgroundColor: palette.surfaceMuted }}
                >
                  <AppText variant="caption" className="text-[12px]">
                    {synonym}
                  </AppText>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        <View
          className="mt-4 flex-row items-center gap-2 border-t pt-4"
          style={{ borderTopColor: palette.border }}
        >
          <View className="flex-1">
            <PrimaryButton
              label={t.editProduct}
              icon="create-outline"
              variant="secondary"
              onPress={() =>
                router.push({ pathname: '/product/edit/[id]', params: { id: product.id } })
              }
              testID="edit-product-button"
            />
          </View>
          <IconButton
            icon="trash-outline"
            label={t.deleteProduct}
            tone="danger"
            onPress={askDelete}
            testID="delete-product-button"
          />
        </View>
      </Card>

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
            tint={palette.primary}
          />
        </View>
      </View>

      {product.notes ? (
        <Card className="mb-4" testID="product-notes">
          <View className="mb-2 flex-row items-center gap-2">
            <IconBadge icon="document-text-outline" size="sm" color={accent} />
            <AppText variant="heading" className="text-[15px]">
              {t.productNotes}
            </AppText>
          </View>
          <AppText variant="body" className="text-[14px] leading-[21px]">
            {product.notes}
          </AppText>
        </Card>
      ) : null}

      <SectionHeader
        title={t.priceHistory}
        icon="receipt-outline"
        tint={palette.warning}
        className="mb-3 mt-1"
      />
      {statistics.count === 0 ? (
        <StatePanel
          kind="empty"
          icon="trending-up-outline"
          title={t.noPriceHistory}
          message={t.recentPurchasesHint}
        />
      ) : (
        <View>
          <Card className="mb-4" tint={palette.warning}>
            <View className="mb-2 flex-row items-start justify-between gap-3">
              <View className="min-w-0 flex-1">
                <AppText variant="label" muted className="text-[10px]">
                  {t.averagePrice}
                </AppText>
                <AppText variant="heading" className="mt-0.5 text-[19px]">
                  {money(statistics.averageMinor ?? 0)}
                </AppText>
              </View>
              {changePercent !== undefined ? (
                <View
                  accessible
                  accessibilityLabel={`${t.priceChange}: ${changePercent > 0 ? '+' : ''}${changePercent.toFixed(1)}%`}
                  className="flex-row items-center gap-1 rounded-full px-2.5 py-1.5"
                  style={{ backgroundColor: `${changeColor}18` }}
                >
                  <Ionicons name={changeIcon} size={13} color={changeColor} />
                  <AppText
                    variant="caption"
                    className="text-[12px] font-semibold"
                    style={{ color: changeColor }}
                  >
                    {`${changePercent > 0 ? '+' : ''}${changePercent.toFixed(1)}%`}
                  </AppText>
                </View>
              ) : null}
            </View>

            <Suspense fallback={<ChartFallback height={140} />}>
              <PriceLineChart values={chartValues} testID="product-price-chart" />
            </Suspense>
            {statistics.unit ? (
              <AppText variant="caption" muted className="mt-1 text-[11px]">
                {`${t.priceByUnit} ${statistics.unit}`}
              </AppText>
            ) : null}

            <View
              className="mt-3 gap-1.5 border-t pt-3"
              style={{ borderTopColor: palette.border }}
            >
              <DetailRow label={t.lowestPrice} value={money(statistics.lowestMinor ?? 0)} />
              <DetailRow label={t.highestPrice} value={money(statistics.highestMinor ?? 0)} />
              <DetailRow
                label={t.totalSpent}
                value={money(statistics.totalSpentMinor)}
                emphasized
              />
              {statistics.units.length > 1 ? (
                <DetailRow
                  label={t.otherUnits}
                  value={statistics.units
                    .slice(1)
                    .map((entry) => `${entry.unit} (${entry.count})`)
                    .join(', ')}
                />
              ) : null}
            </View>
          </Card>

          <SectionHeader title={t.recentPurchases} icon="bag-handle-outline" className="mb-2.5" />
          {purchases.map((purchase) => (
            <Card key={purchase.id} className="mb-2.5">
              <View className="flex-row items-start gap-3">
                <IconBadge icon="receipt-outline" size="sm" color={accent} />
                <View className="min-w-0 flex-1">
                  <View className="flex-row items-start justify-between gap-3">
                    <View className="min-w-0 flex-1">
                      <AppText variant="caption" className="font-semibold">
                        {formatDate(purchase.purchasedAt)}
                      </AppText>
                      <AppText variant="caption" muted className="mt-0.5 text-[12px]">
                        {`${purchase.quantity} ${unitLabel(purchase.unit, purchase.customUnit, language)}`}
                        {purchase.storeName ? ` · ${purchase.storeName}` : ''}
                      </AppText>
                    </View>
                    <View className="shrink-0 items-end">
                      <AppText variant="heading" className="text-[16px]">
                        {money(purchase.totalPriceMinor)}
                      </AppText>
                      {purchase.unitPriceMinor !== undefined ? (
                        <AppText variant="caption" muted className="text-[11px]">
                          {`${t.unitPrice}: ${money(purchase.unitPriceMinor)}`}
                        </AppText>
                      ) : null}
                    </View>
                  </View>
                  {purchase.notes ? (
                    <AppText variant="caption" muted className="mt-2 text-[12px]">
                      {purchase.notes}
                    </AppText>
                  ) : null}
                  {purchase.noteImages && purchase.noteImages.length > 0 ? (
                    <View className="mt-2">
                      <NoteImageGallery
                        images={purchase.noteImages}
                        size={56}
                        testID={`purchase-note-images-${purchase.id}`}
                      />
                    </View>
                  ) : null}
                  {purchase.correctedAt !== undefined &&
                  purchase.previousTotalPriceMinor !== undefined ? (
                    <AppText variant="caption" muted className="mt-2 text-[11px]">
                      {`${t.correctedFrom} ${
                        purchase.previousUnitPriceMinor !== undefined &&
                        purchase.unitPriceMinor !== undefined
                          ? `${money(purchase.previousUnitPriceMinor)} → ${money(purchase.unitPriceMinor)}`
                          : `${money(purchase.previousTotalPriceMinor)} → ${money(purchase.totalPriceMinor)}`
                      } · ${formatDate(purchase.correctedAt)}`}
                    </AppText>
                  ) : null}
                </View>
              </View>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
