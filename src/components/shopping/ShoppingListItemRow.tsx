import { memo } from 'react';

import { View } from 'react-native';

import { AppText, Card, CategoryIcon, IconButton } from '@/components/common';
import { StatusChip } from './StatusChip';
import { NoteImageGallery } from '@/components/notes/NoteImageGallery';
import { ProductImage } from '@/components/products/ProductImage';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import type { Category, NoteImage, Product, ShoppingListItem } from '@/types';
import { categoryName } from '@/features/categories/repository';
import { productDisplayName } from '@/features/products/productMatching';
import { unitLabel } from '@/constants/units';
import { formatDate } from '@/utils/dates';
import { formatMoney } from '@/utils/money';
import { noteImagesOf } from '@/utils/noteImages';
import { usePreferencesStore } from '@/store/preferences';
import { useSessionStore } from '@/store/session';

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
  /** Undoes a confirmed purchase; only passed while the list is unlocked. */
  onUndo?: () => void;
  /** Note saved with the purchase itself (the item's own note is `item.notes`). */
  purchaseNotes?: string;
  /** Pictures saved with the purchase itself. */
  purchaseNoteImages?: readonly NoteImage[];
}

export const ShoppingListItemRow = memo(function ShoppingListItemRow({
  item,
  category,
  product,
  canRemove = true,
  canPurchase = false,
  onEdit,
  onRemove,
  onPurchase,
  onUndo,
  purchaseNotes,
  purchaseNoteImages,
}: ShoppingListItemRowProps) {
  const t = useStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const currency = usePreferencesStore((state) => state.currency);
  const displayName = useSessionStore((state) => state.session.displayName);
  const addedByName = displayName.trim() || t.you;

  const title = product ? productDisplayName(product, language) : item.productNameSnapshot;
  const purchased = item.status === 'purchased' || item.status === 'partially_purchased';
  const unit = unitLabel(item.unit, item.customUnit, language);
  const purchasedQuantity = item.actualQuantity ?? item.quantity;
  const totalMinor = item.actualPriceMinor;
  const unitPriceMinor = item.actualUnitPriceMinor
    ?? (totalMinor !== undefined && purchasedQuantity > 0 ? Math.round(totalMinor / purchasedQuantity) : undefined);
  const tint =
    item.status === 'purchased'
      ? palette.success
      : item.status === 'partially_purchased'
        ? palette.warning
        : item.status === 'unavailable'
          ? palette.textMuted
          : undefined;

  // Tapping the card opens the most useful action for its state, so the row
  // does not depend on the small buttons at the bottom to be usable.
  const rowPress = !purchased
    ? onEdit
    : canPurchase && onPurchase
      ? onPurchase
      : undefined;
  const hasPurchaseNote =
    Boolean(purchaseNotes) || (purchaseNoteImages?.length ?? 0) > 0;
  // Notes saved with the purchase (or with an "unavailable" attempt) are shown
  // on the confirmed row, never mixed with the note the shopper wrote when the
  // item was first requested.
  const purchaseNoteBlock = hasPurchaseNote ? (
    <>
      {purchaseNotes ? (
        <AppText
          variant="caption"
          muted
          className="mt-1"
          numberOfLines={3}
          testID={`shopping-item-purchase-notes-${item.id}`}
        >
          {`${t.purchaseNotes}: ${purchaseNotes}`}
        </AppText>
      ) : null}
      {purchaseNoteImages && purchaseNoteImages.length > 0 ? (
        <View className="mt-2">
          <NoteImageGallery
            images={purchaseNoteImages}
            size={56}
            testID={`shopping-item-purchase-note-images-${item.id}`}
          />
        </View>
      ) : null}
    </>
  ) : null;

  return (
    <Card
      testID={`shopping-item-${item.id}`}
      className="mb-2.5"
      tint={tint}
      onPress={rowPress}
    >
      <View className="flex-row items-start gap-3">
        {product?.imageFileName ? (
          <ProductImage
            fileName={product.imageFileName}
            size={38}
            testID={`shopping-item-product-image-${item.id}`}
          />
        ) : category ? (
          <CategoryIcon icon={category.icon} color={category.color} size={38} />
        ) : (
          <View
            className="h-[38px] w-[38px] items-center justify-center rounded-xl"
            style={{ backgroundColor: palette.surfaceMuted }}
          />
        )}
        <View className="min-w-0 flex-1">
          <AppText variant="heading" numberOfLines={2}>
            {title}
          </AppText>
          <View className="mt-1 flex-row flex-wrap items-center gap-x-2 gap-y-1">
            <View
              className="rounded-full px-2 py-0.5"
              style={{ backgroundColor: palette.surfaceMuted }}
            >
              <AppText variant="caption" className="text-[12px] font-medium">
                {`${item.quantity} ${unit}`}
              </AppText>
            </View>
            {category ? (
              <AppText variant="caption" muted numberOfLines={1}>
                {categoryName(category, language)}
              </AppText>
            ) : null}
          </View>
          {item.notes ? (
            <AppText variant="caption" muted className="mt-1.5" numberOfLines={2}>
              {item.notes}
            </AppText>
          ) : null}
          {noteImagesOf(item).length > 0 ? (
            <View className="mt-2">
              <NoteImageGallery
                images={noteImagesOf(item)}
                size={56}
                testID={`shopping-item-note-images-${item.id}`}
              />
            </View>
          ) : null}
        </View>
        <StatusChip status={item.status} />
      </View>

      {purchased && totalMinor !== undefined ? (
        <View
          className="mt-3 rounded-xl border px-3 py-2.5"
          style={{ borderColor: `${palette.primary}2E`, backgroundColor: `${palette.primary}0D` }}
          testID={`shopping-item-total-${item.id}`}
        >
          <View className="flex-row items-center justify-between gap-3">
            <AppText variant="caption" muted className="min-w-0 flex-1">
              {`${t.unitPrice}: ${unitPriceMinor === undefined ? '—' : formatMoney(unitPriceMinor, currency)} × ${purchasedQuantity} ${unit}`}
            </AppText>
            <AppText variant="heading" className="shrink-0 text-[16px]">
              {formatMoney(totalMinor, currency)}
            </AppText>
          </View>
          {purchaseNoteBlock}
          {item.storeName ? (
            <AppText variant="caption" muted className="mt-1" numberOfLines={1}>
              {`${t.storeName}: ${item.storeName}`}
            </AppText>
          ) : null}
        </View>
      ) : item.status === 'unavailable' && purchaseNoteBlock ? (
        <View
          className="mt-3 rounded-xl border px-3 py-2.5"
          style={{ borderColor: palette.border, backgroundColor: palette.surfaceMuted }}
          testID={`shopping-item-purchase-note-${item.id}`}
        >
          {purchaseNoteBlock}
        </View>
      ) : null}

      <View className="mt-2.5 flex-row items-center justify-between gap-2">
        <AppText variant="caption" muted className="min-w-0 flex-1 text-[11px]" numberOfLines={1}>
          {`${addedByName} · ${formatDate(item.updatedAt)}`}
        </AppText>

        <View className="flex-row items-center gap-1">
          {item.status === 'pending' ? (
            <>
              {canPurchase && onPurchase ? (
                <IconButton
                  icon="checkmark"
                  label={t.finalizePurchase}
                  tone="primary"
                  size="sm"
                  onPress={onPurchase}
                />
              ) : null}
              <IconButton
                icon="pencil-outline"
                label={t.edit}
                size="sm"
                onPress={onEdit}
              />
              {canRemove ? (
                <IconButton
                  icon="trash-outline"
                  label={t.remove}
                  tone="danger"
                  size="sm"
                  onPress={onRemove}
                />
              ) : null}
            </>
          ) : purchased && canPurchase && onPurchase ? (
            <>
              <IconButton
                icon="pencil-outline"
                label={t.editPurchase}
                size="sm"
                onPress={onPurchase}
              />
              {onUndo ? (
                <IconButton
                  icon="arrow-undo-outline"
                  label={t.undoPurchase}
                  tone="danger"
                  size="sm"
                  onPress={onUndo}
                />
              ) : null}
            </>
          ) : item.status === 'unavailable' && onUndo ? (
            <IconButton
              icon="arrow-undo-outline"
              label={t.undoPurchase}
              tone="danger"
              size="sm"
              onPress={onUndo}
            />
          ) : null}
        </View>
      </View>
    </Card>
  );
});
