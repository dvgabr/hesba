import { View } from 'react-native';

import { AppText, Card, CategoryIcon } from '@/components/common';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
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
  onPress?: () => void;
  onAdd?: () => void;
}

export function ProductCard({ product, category, onPress, onAdd }: ProductCardProps) {
  const t = useStrings();
  const { palette } = useAppTheme();
  const currency = usePreferencesStore((state) => state.currency);

  return (
    <Card onPress={onPress} testID={`product-${product.id}`} className="mb-3">
      <View className="flex-row items-start gap-3">
        {category ? <CategoryIcon icon={category.icon} color={category.color} size={40} /> : null}
        <View className="flex-1">
          <AppText variant="heading">{productDisplayName(product)}</AppText>
          <AppText variant="caption" muted className="mt-1">
            {[
              category ? categoryName(category) : null,
              unitLabel(product.defaultUnit, product.customUnit),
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
            className="font-semibold"
            style={{ color: palette.primary }}
            onPress={onAdd}
            testID={`add-product-${product.id}`}
          >
            {t.addToList}
          </AppText>
        ) : null}
      </View>
    </Card>
  );
}
