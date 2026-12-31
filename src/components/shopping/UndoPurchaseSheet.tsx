import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import { StatusChip } from './StatusChip';
import {
  AppText,
  BottomSheet,
  DetailRow,
  IconBadge,
  PrimaryButton,
} from '@/components/common';
import { productDisplayName } from '@/features/products/productMatching';
import { unitLabel } from '@/constants/units';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import { usePreferencesStore } from '@/store/preferences';
import type { Product, ShoppingListItem } from '@/types';
import { formatMoney } from '@/utils/money';

interface UndoPurchaseSheetProps {
  visible: boolean;
  item: ShoppingListItem | null;
  /** Catalog entry for the item, used for the localized product name. */
  product?: Product;
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}

/**
 * Confirmation for taking a confirmed row back to "not bought".
 *
 * It shows what is about to be undone (product, quantity, price and store)
 * before the destructive action, so the user can check it is the right row,
 * and keeps the sheet open with the error if the undo cannot be saved.
 */
export function UndoPurchaseSheet({
  visible,
  item,
  product,
  busy = false,
  error = null,
  onConfirm,
  onClose,
}: UndoPurchaseSheetProps) {
  const t = useStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const currency = usePreferencesStore((state) => state.currency);

  if (!item) return null;

  const displayName = product
    ? productDisplayName(product, language)
    : item.productNameSnapshot;
  const purchased =
    item.status === 'purchased' || item.status === 'partially_purchased';
  const unit = unitLabel(item.unit, item.customUnit, language);
  const quantity = item.actualQuantity ?? item.quantity;
  const totalMinor = item.actualPriceMinor;
  const unitPriceMinor =
    item.actualUnitPriceMinor ??
    (totalMinor !== undefined && quantity > 0
      ? Math.round(totalMinor / quantity)
      : undefined);

  return (
    <BottomSheet
      visible={visible}
      title={t.undoPurchaseTitle}
      onClose={() => {
        if (!busy) onClose();
      }}
      testID="undo-purchase-sheet"
    >
      <View
        className="mb-3 rounded-2xl border px-4 py-3"
        style={{ borderColor: palette.border, backgroundColor: palette.surfaceMuted }}
        testID="undo-purchase-summary"
      >
        <View className="flex-row items-center gap-3">
          <IconBadge
            icon={purchased ? 'receipt-outline' : 'ban-outline'}
            color={purchased ? palette.primary : palette.textMuted}
          />
          <View className="min-w-0 flex-1">
            <AppText variant="heading" numberOfLines={2}>
              {displayName}
            </AppText>
            <AppText variant="caption" muted className="mt-0.5">
              {`${quantity} ${unit}`}
            </AppText>
          </View>
          <StatusChip status={item.status} />
        </View>

        {purchased ? (
          <View
            className="mt-3 gap-1.5 border-t pt-3"
            style={{ borderTopColor: palette.border }}
          >
            {unitPriceMinor !== undefined ? (
              <DetailRow label={t.unitPrice} value={formatMoney(unitPriceMinor, currency)} />
            ) : null}
            {totalMinor !== undefined ? (
              <DetailRow
                label={t.purchaseTotal}
                value={formatMoney(totalMinor, currency)}
                emphasized
              />
            ) : null}
            {item.storeName ? (
              <DetailRow label={t.storeName} value={item.storeName} />
            ) : null}
          </View>
        ) : null}
      </View>

      <View
        className="mb-4 flex-row items-start gap-2.5 rounded-2xl border px-3.5 py-3"
        style={{
          borderColor: `${palette.danger}40`,
          backgroundColor: `${palette.danger}0D`,
        }}
      >
        <Ionicons name="information-circle-outline" size={19} color={palette.danger} />
        <AppText variant="caption" className="min-w-0 flex-1">
          {purchased ? t.confirmUndoPurchase : t.confirmUndoUnavailable}
        </AppText>
      </View>

      {error ? (
        <AppText
          variant="caption"
          className="mb-3 px-1"
          style={{ color: palette.danger }}
          testID="undo-purchase-error"
        >
          {error}
        </AppText>
      ) : null}

      <PrimaryButton
        label={t.undoPurchase}
        icon="arrow-undo-outline"
        variant="danger"
        loading={busy}
        onPress={onConfirm}
        testID="confirm-undo-purchase-action"
      />
    </BottomSheet>
  );
}
