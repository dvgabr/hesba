import { memo } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { AppText, Card, CategoryIcon } from '@/components/common';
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

function ProductCardComponent({ product, category, onPress, onAdd, onToggleFavorite }: ProductCardProps) {
  const t = useStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const currency = usePreferencesStore((state) => state.currency);
  const primaryName = productDisplayName(product, language);
  const alternateName = language === 'ar' ? product.nameEn : product.nameAr;
  const showAlternate = Boolean(alternateName && alternateName !== primaryName);

  return (
    <Card className="mb-3">
      <View className="flex-row items-start gap-3">
        <Pressable
          testID={`product-${product.id}`}
          accessibilityRole="button"
          onPress={onPress ? () => onPress(product) : undefined}
          disabled={!onPress}
          className="min-w-0 flex-1 flex-row items-start gap-3 active:opacity-70"
        >
          {category ? <CategoryIcon icon={category.icon} color={category.color} size={40} /> : null}
          <View className="min-w-0 flex-1">
            <AppText variant="heading" numberOfLines={2}>{primaryName}</AppText>
            {showAlternate ? (
              <AppText
                variant="caption"
                muted
                className="mt-0.5"
                numberOfLines={1}
                style={{ writingDirection: language === 'ar' ? 'ltr' : 'rtl' }}
              >
                {alternateName}
              </AppText>
            ) : null}
            <AppText variant="caption" muted className="mt-1">
              {[
                category ? categoryName(category, language) : null,
                unitLabel(product.defaultUnit, product.customUnit, language),
              ].filter(Boolean).join(' · ')}
            </AppText>
            <AppText variant="caption" muted className="mt-1">
              {product.lastKnownPriceMinor !== undefined
                ? `${t.lastPrice}: ${formatMoney(product.lastKnownPriceMinor, currency)}`
                : t.priceNotSet}
            </AppText>
            {product.lastPurchasedAt ? (
              <AppText variant="caption" muted className="mt-1">
                {`${t.lastPurchased}: ${formatDate(product.lastPurchasedAt)}`}
              </AppText>
            ) : null}
          </View>
        </Pressable>

        <View className="shrink-0 flex-row items-start gap-1">
          {onAdd ? (
            <Pressable
              testID={`add-product-${product.id}`}
              accessibilityRole="button"
              accessibilityLabel={t.addToList}
              hitSlop={8}
              onPress={() => onAdd(product)}
              className="p-1 active:opacity-60"
            >
              <Ionicons name="add-circle-outline" size={20} color={palette.primary} />
            </Pressable>
          ) : null}
          {onToggleFavorite ? (
            <Pressable
              testID={`favorite-product-${product.id}`}
              accessibilityRole="button"
              accessibilityLabel={product.isFavorite ? t.removeFavorite : t.addFavorite}
              hitSlop={8}
              onPress={() => onToggleFavorite(product)}
              className="p-1 active:opacity-60"
            >
              <Ionicons
                name={product.isFavorite ? 'star' : 'star-outline'}
                size={20}
                color={product.isFavorite ? palette.warning : palette.textMuted}
              />
            </Pressable>
          ) : null}
        </View>
      </View>
    </Card>
  );
}

/** Catalog rows are recycled often; skip work when the product did not change. */
export const ProductCard = memo(ProductCardComponent);
