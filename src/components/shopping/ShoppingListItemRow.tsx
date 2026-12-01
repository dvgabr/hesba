import { View } from 'react-native';

import { AppText, Card, CategoryIcon } from '@/components/common';
import { StatusChip } from './StatusChip';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import type { Category, Product, ShoppingListItem } from '@/types';
import { categoryName } from '@/features/categories/repository';
import { productDisplayName } from '@/features/products/productMatching';
import { unitLabel } from '@/constants/units';
import { formatDate } from '@/utils/dates';
import { formatMoney } from '@/utils/money';
import { usePreferencesStore } from '@/store/preferences';

interface ShoppingListItemRowProps {
  item: ShoppingListItem;
  category?: Category;
  /** Catalog entry for this item, when it still exists; used for localized names. */
  product?: Product;
  canRemove?: boolean;
  canPurchase?: boolean;
  onEdit: () => void;
  onRemove: () => void;
  onPurchase?: () => void;
}

export function ShoppingListItemRow({
  item,
  category,
  product,
  canRemove = true,
  canPurchase = false,
  onEdit,
  onRemove,
  onPurchase,
}: ShoppingListItemRowProps) {
  const t = useStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const currency = usePreferencesStore((state) => state.currency);
  const actionColor = palette.primary;

  const title = product ? productDisplayName(product, language) : item.productNameSnapshot;
  const purchased = item.status === 'purchased' || item.status === 'partially_purchased';
  const unit = unitLabel(item.unit, item.customUnit, language);
  const purchasedQuantity = item.actualQuantity ?? item.quantity;
  const totalMinor = item.actualPriceMinor;
  const unitPriceMinor = item.actualUnitPriceMinor
    ?? (totalMinor !== undefined && purchasedQuantity > 0 ? Math.round(totalMinor / purchasedQuantity) : undefined);

  return (
    <Card testID={`shopping-item-${item.id}`} className="mb-3">
      <View className="flex-row items-start gap-3">
        {category ? <CategoryIcon icon={category.icon} color={category.color} size={36} /> : null}
        <View className="min-w-0 flex-1">
          <AppText variant="heading" numberOfLines={2}>{title}</AppText>
          <AppText variant="caption" muted className="mt-1" numberOfLines={2}>
            {`${item.quantity} ${unit}`}
            {category ? ` · ${categoryName(category, language)}` : ''}
          </AppText>
          {item.notes ? (
            <AppText variant="caption" muted className="mt-1" numberOfLines={2}>
              {item.notes}
            </AppText>
          ) : null}
        </View>
        <View className="shrink-0">
          <StatusChip status={item.status} />
        </View>
      </View>

      {purchased && totalMinor !== undefined ? (
        <View
          className="mt-3 rounded-xl border px-3 py-2"
          style={{ borderColor: palette.border, backgroundColor: palette.surfaceMuted }}
          testID={`shopping-item-total-${item.id}`}
        >
          <View className="flex-row items-center justify-between gap-3">
            <AppText variant="caption" muted className="min-w-0 flex-1">
              {`${t.unitPrice}: ${unitPriceMinor === undefined ? '—' : formatMoney(unitPriceMinor, currency)} × ${purchasedQuantity} ${unit}`}
            </AppText>
            <AppText variant="caption" className="shrink-0 font-semibold">
              {formatMoney(totalMinor, currency)}
            </AppText>
          </View>
          {item.storeName ? (
            <AppText variant="caption" muted className="mt-1" numberOfLines={1}>
              {`${t.storeName}: ${item.storeName}`}
            </AppText>
          ) : null}
        </View>
      ) : null}

      <View className="mt-3 gap-2">
        <AppText variant="caption" muted numberOfLines={1}>
          {`${t.addedBy}: ${item.addedBy.slice(0, 8)} · ${formatDate(item.updatedAt)}`}
        </AppText>
        <View className="flex-row flex-wrap items-center justify-end gap-x-4 gap-y-2">
          {item.status === 'pending' ? (
            <>
              {canPurchase && onPurchase ? (
                <AppText variant="caption" className="font-semibold" style={{ color: actionColor }} onPress={onPurchase}>
                  {t.finalizePurchase}
                </AppText>
              ) : null}
              <AppText variant="caption" className="font-semibold" style={{ color: actionColor }} onPress={onEdit}>
                {t.edit}
              </AppText>
              {canRemove ? (
                <AppText variant="caption" className="font-semibold" style={{ color: palette.danger }} onPress={onRemove}>
                  {t.remove}
                </AppText>
              ) : null}
            </>
          ) : purchased && canPurchase && onPurchase ? (
            <AppText variant="caption" className="font-semibold" style={{ color: actionColor }} onPress={onPurchase}>
              {t.editPurchase}
            </AppText>
          ) : null}
        </View>
      </View>
    </Card>
  );
}
