import { View } from 'react-native';

import { AppText, Card, CategoryIcon } from '@/components/common';
import { StatusChip } from './StatusChip';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import type { Category, ShoppingListItem } from '@/types';
import { categoryName } from '@/features/categories/repository';
import { unitLabel } from '@/constants/units';
import { formatDate } from '@/utils/dates';
import { formatMoney } from '@/utils/money';
import { usePreferencesStore } from '@/store/preferences';

interface ShoppingListItemRowProps {
  item: ShoppingListItem;
  category?: Category;
  canRemove?: boolean;
  canPurchase?: boolean;
  onEdit: () => void;
  onRemove: () => void;
  onPurchase?: () => void;
}

export function ShoppingListItemRow({
  item,
  category,
  canRemove = true,
  canPurchase = false,
  onEdit,
  onRemove,
  onPurchase,
}: ShoppingListItemRowProps) {
  const t = useStrings();
  const { palette } = useAppTheme();
  const currency = usePreferencesStore((state) => state.currency);
  const actionColor = palette.primary;

  return (
    <Card testID={`shopping-item-${item.id}`} className="mb-3">
      <View className="flex-row items-start gap-3">
        {category ? <CategoryIcon icon={category.icon} color={category.color} size={36} /> : null}
        <View className="flex-1">
          <AppText variant="heading">{item.productNameSnapshot}</AppText>
          <AppText variant="caption" muted className="mt-1">
            {`${item.quantity} ${unitLabel(item.unit, item.customUnit)}`}
            {category ? ` · ${categoryName(category)}` : ''}
          </AppText>
          {item.notes ? (
            <AppText variant="caption" muted className="mt-1" numberOfLines={2}>
              {item.notes}
            </AppText>
          ) : null}
        </View>
        <StatusChip status={item.status} />
      </View>

      <View className="mt-3 flex-row items-center justify-between gap-3">
        <AppText variant="caption" muted>
          {`${t.addedBy}: ${item.addedBy.slice(0, 8)} · ${formatDate(item.updatedAt)}`}
        </AppText>
        <View className="flex-row gap-4">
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
          ) : null}
        </View>
      </View>

      {item.actualPriceMinor !== undefined ? (
        <AppText variant="caption" className="mt-2 font-semibold">
          {formatMoney(item.actualPriceMinor, currency)}
        </AppText>
      ) : null}
    </Card>
  );
}
