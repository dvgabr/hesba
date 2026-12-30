import { useState } from 'react';

import { View } from 'react-native';

import { NoteImageGallery } from './NoteImageGallery';
import { ActionSheet } from '@/components/common/ActionSheet';
import { ConfirmSheet } from '@/components/common/ConfirmSheet';
import { AppText } from '@/components/common/AppText';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import type { NoteImageSource } from '@/features/notes/pickNoteImage';
import { MAX_NOTE_IMAGES } from '@/utils/noteImages';
import type { NoteImage } from '@/types';

interface NoteImagesPickerProps {
  images: readonly NoteImage[];
  onAdd: (source: NoteImageSource) => void | Promise<void>;
  onRemove: (imageId: string) => void | Promise<void>;
  busy?: boolean;
  error?: string | null;
  available?: boolean;
  testID?: string;
}

/**
 * The picture side of a note: the thumbnails, the add button and its camera /
 * library choice, and the confirmation before a picture is deleted. It owns no
 * storage, so the same control works for a saved item (each change is written
 * as it happens) and for a form that has not been saved yet (changes are kept
 * until Save). Tapping a thumbnail opens the full-screen, zoomable viewer.
 */
export function NoteImagesPicker({
  images,
  onAdd,
  onRemove,
  busy = false,
  error = null,
  available = true,
  testID,
}: NoteImagesPickerProps) {
  const t = useStrings();
  const { palette } = useAppTheme();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [pendingRemoval, setPendingRemoval] = useState<string | null>(null);

  const atLimit = images.length >= MAX_NOTE_IMAGES;
  const limitMessage = t.imageLimitReached.replace('{count}', String(MAX_NOTE_IMAGES));

  // The × only asks; the removal happens from the app's own confirmation sheet.
  const pick = (source: NoteImageSource) => {
    void onAdd(source);
  };

  return (
    <View testID={testID}>
      <NoteImageGallery
        images={images}
        size={84}
        onRemove={(imageId) => setPendingRemoval(imageId)}
        testID="note-images-editor"
      />

      <AppText variant="caption" muted className="mt-2 text-[11px]">
        {t.noteImagesHint}
      </AppText>

      {!available ? (
        <AppText variant="caption" muted className="mt-1 text-[11px]">
          {t.noteImagesMobileOnly}
        </AppText>
      ) : atLimit ? (
        <AppText variant="caption" muted className="mt-1 text-[11px]">
          {limitMessage}
        </AppText>
      ) : (
        <View className="mt-2">
          <PrimaryButton
            label={t.addImage}
            icon="image-outline"
            variant="secondary"
            size="sm"
            loading={busy}
            onPress={() => setSheetOpen(true)}
            testID="add-note-image-button"
          />
        </View>
      )}

      {error ? (
        <AppText variant="caption" className="mt-2 text-[11px]" style={{ color: palette.danger }}>
          {error}
        </AppText>
      ) : null}

      <ConfirmSheet
        visible={pendingRemoval !== null}
        title={t.removeImage}
        message={t.confirmRemoveImage}
        confirmLabel={t.removeImage}
        onClose={() => setPendingRemoval(null)}
        onConfirm={() => {
          if (pendingRemoval) void onRemove(pendingRemoval);
          setPendingRemoval(null);
        }}
        testID="confirm-remove-note-image"
      />

      <ActionSheet
        visible={sheetOpen}
        title={t.addImage}
        onClose={() => setSheetOpen(false)}
        testID="note-image-sheet"
        actions={[
          {
            key: 'note-image-camera',
            label: t.takePhoto,
            icon: 'camera-outline',
            onPress: () => pick('camera'),
          },
          {
            key: 'note-image-library',
            label: t.choosePhoto,
            icon: 'images-outline',
            onPress: () => pick('library'),
          },
        ]}
      />
    </View>
  );
}
