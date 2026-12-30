import { useState } from 'react';

import { View } from 'react-native';

import { ProductImage } from './ProductImage';
import { ActionSheet } from '@/components/common/ActionSheet';
import { ConfirmSheet } from '@/components/common/ConfirmSheet';
import { AppText } from '@/components/common/AppText';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { useProductImage, type ProductImageSource } from '@/features/notes/useProductImage';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';

interface ProductImageEditorProps {
  productId: string;
  fileName?: string;
}

/**
 * The product's one picture, set or replaced from the product form.
 *
 * It is written as soon as it is picked, like a note picture, so it is never a
 * draft a restart could lose; the rest of the form still saves with Save.
 */
export function ProductImageEditor({ productId, fileName }: ProductImageEditorProps) {
  const t = useStrings();
  const { palette } = useAppTheme();
  const { pick, clear, busy, error, available } = useProductImage(productId);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const choose = (source: ProductImageSource) => {
    void pick(source);
  };

  const askRemove = () => setConfirming(true);

  return (
    <View>
      <View className="flex-row items-center gap-3">
        <ProductImage fileName={fileName} size={84} rounded="xl" testID="product-image-editor" />
        <View className="min-w-0 flex-1 gap-2">
          {available ? (
            <PrimaryButton
              label={fileName ? t.changeImage : t.addImage}
              icon="image-outline"
              variant="secondary"
              size="sm"
              loading={busy}
              onPress={() => setSheetOpen(true)}
              testID="product-image-button"
            />
          ) : (
            <AppText variant="caption" muted className="text-[11px]">
              {t.noteImagesMobileOnly}
            </AppText>
          )}
          {fileName && available ? (
            <PrimaryButton
              label={t.removeImage}
              icon="trash-outline"
              variant="ghost"
              size="sm"
              onPress={askRemove}
              testID="product-image-remove"
            />
          ) : null}
        </View>
      </View>

      {error ? (
        <AppText variant="caption" className="mt-2 text-[11px]" style={{ color: palette.danger }}>
          {error}
        </AppText>
      ) : null}

      <ConfirmSheet
        visible={confirming}
        title={t.removeImage}
        message={t.confirmRemoveImage}
        confirmLabel={t.removeImage}
        onClose={() => setConfirming(false)}
        onConfirm={() => void clear()}
        testID="confirm-remove-product-image"
      />

      <ActionSheet
        visible={sheetOpen}
        title={t.productImage}
        onClose={() => setSheetOpen(false)}
        testID="product-image-sheet"
        actions={[
          {
            key: 'product-image-camera',
            label: t.takePhoto,
            icon: 'camera-outline',
            onPress: () => choose('camera'),
          },
          {
            key: 'product-image-library',
            label: t.choosePhoto,
            icon: 'images-outline',
            onPress: () => choose('library'),
          },
        ]}
      />
    </View>
  );
}
