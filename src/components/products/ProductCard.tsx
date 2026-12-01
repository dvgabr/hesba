import { memo } from 'react';

import { View } from 'react-native';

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
}

function ProductCardComponent({ product, category, onPress, onAdd }: ProductCardProps) {
  const t = useStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const currency = usePreferencesStore((state) => state.currency);
  const primaryName = productDisplayName(product, language);
  const alternateName = language === 'ar' ? product.nameEn : product.nameAr;
  const showAlternate = Boolean(alternateName && alternateName !== primaryName);

  return (
    <Card
      onPress={onPress ? () => onPress(product) : undefined}
      testID={`product-${product.id}`}
      className="mb-3"
    >
      <View className="flex-row items-start gap-3">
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
        {onAdd ? (
          <AppText
            variant="caption"
            className="shrink-0 font-semibold"
            style={{ color: palette.primary }}
            onPress={() => onAdd(product)}
            testID={`add-product-${product.id}`}
          >
            {t.addToList}
          </AppText>
        ) : null}
      </View>
    </Card>
  );
}

/** Catalog rows are recycled often; skip work when the product did not change. */
export const ProductCard = memo(ProductCardComponent);
