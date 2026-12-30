import { memo } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { AppText, Card, CategoryIcon } from '@/components/common';
import { ProductImage } from './ProductImage';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import { categoryName } from '@/features/categories/repository';
import { productDisplayName } from '@/features/products/productMatching';
import type { Category, Product } from '@/types';
import { unitLabel } from '@/constants/units';
import { formatDate } from '@/utils/dates';
import { formatMoney } from '@/utils/money';
import { usePreferencesStore } from '@/store/preferences';

interface ProductCardProps {
  product: Product;
  category?: Category;
  onPress?: (product: Product) => void;
  onAdd?: (product: Product) => void;
  onToggleFavorite?: (product: Product) => void;
}

export const ProductCard = memo(function ProductCard({
  product,
  category,
  onPress,
  onAdd,
  onToggleFavorite,
}: ProductCardProps) {
  const t = useStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const currency = usePreferencesStore((state) => state.currency);
  const primaryName = productDisplayName(product, language);
  const alternateName = language === 'ar' ? product.nameEn : product.nameAr;
  const showAlternate = Boolean(alternateName && alternateName !== primaryName);
  const hasPrice = product.lastKnownPriceMinor !== undefined;

  return (
    <Card className="mb-2.5" tint={category?.color}>
      <View className="flex-row items-start gap-3">
        <Pressable
          testID={`product-${product.id}`}
          accessibilityRole="button"
          accessibilityLabel={primaryName}
          onPress={onPress ? () => onPress(product) : undefined}
          disabled={!onPress}
          className="min-w-0 flex-1 flex-row items-start gap-3 active:opacity-70"
        >
          {product.imageFileName ? (
            <ProductImage
              fileName={product.imageFileName}
              size={40}
              testID={`product-image-${product.id}`}
            />
          ) : category ? (
            <CategoryIcon icon={category.icon} color={category.color} size={40} />
          ) : (
            <View
              className="h-10 w-10 items-center justify-center rounded-xl"
              style={{ backgroundColor: palette.surfaceMuted }}
            >
              <Ionicons name="basket-outline" size={20} color={palette.textMuted} />
            </View>
          )}

          <View className="min-w-0 flex-1">
            <AppText variant="heading" numberOfLines={1}>
              {primaryName}
            </AppText>
            {showAlternate ? (
              <AppText
                variant="caption"
                muted
                className="mt-0.5 text-[12px]"
                numberOfLines={1}
                style={{ writingDirection: language === 'ar' ? 'ltr' : 'rtl' }}
              >
                {alternateName}
              </AppText>
            ) : null}
            <AppText variant="caption" muted className="mt-1 text-[12px]" numberOfLines={1}>
              {[
                category ? categoryName(category, language) : null,
                unitLabel(product.defaultUnit, product.customUnit, language),
                product.purchaseCount > 0
                  ? `${product.purchaseCount} ${t.timesPurchased}`
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </AppText>

            <View className="mt-2 flex-row flex-wrap items-center gap-2">
              <View
                className="rounded-full px-2.5 py-1"
                style={{ backgroundColor: hasPrice ? `${palette.primary}14` : palette.surfaceMuted }}
              >
                <AppText
                  variant="caption"
                  className="text-[12px] font-semibold"
                  style={{ color: hasPrice ? palette.primary : palette.textMuted }}
                >
                  {hasPrice ? formatMoney(product.lastKnownPriceMinor!, currency) : t.priceNotSet}
                </AppText>
              </View>
              {product.lastPurchasedAt ? (
                <AppText variant="caption" muted className="text-[11px]">
                  {`${t.lastPurchased}: ${formatDate(product.lastPurchasedAt)}`}
                </AppText>
              ) : null}
            </View>
          </View>
        </Pressable>

        <View className="shrink-0 items-center gap-1">
          {onToggleFavorite ? (
            <Pressable
              testID={`favorite-product-${product.id}`}
              accessibilityRole="button"
              accessibilityLabel={product.isFavorite ? t.removeFavorite : t.addFavorite}
              hitSlop={6}
              onPress={() => onToggleFavorite(product)}
              className="h-9 w-9 items-center justify-center rounded-full active:opacity-60"
              style={{ backgroundColor: product.isFavorite ? `${palette.warning}18` : palette.surfaceMuted }}
            >
              <Ionicons
                name={product.isFavorite ? 'star' : 'star-outline'}
                size={17}
                color={product.isFavorite ? palette.warning : palette.textMuted}
              />
            </Pressable>
          ) : null}
          {onAdd ? (
            <Pressable
              testID={`add-product-${product.id}`}
              accessibilityRole="button"
              accessibilityLabel={t.addToList}
              hitSlop={6}
              onPress={() => onAdd(product)}
              className="h-9 w-9 items-center justify-center rounded-full active:opacity-60"
              style={{ backgroundColor: `${palette.primary}16` }}
            >
              <Ionicons name="add" size={19} color={palette.primary} />
            </Pressable>
          ) : null}
        </View>
      </View>
    </Card>
  );
});
