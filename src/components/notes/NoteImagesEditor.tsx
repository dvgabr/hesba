import { useState } from 'react';

import { View } from 'react-native';

import { NoteImageGallery } from './NoteImageGallery';
import { ActionSheet } from '@/components/common/ActionSheet';
import { ConfirmSheet } from '@/components/common/ConfirmSheet';
import { AppText } from '@/components/common/AppText';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { useNoteImages, type NoteImageSource, type NoteImageTarget } from '@/features/notes/useNoteImages';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import { MAX_NOTE_IMAGES } from '@/utils/noteImages';
import type { NoteImage } from '@/types';

interface NoteImagesEditorProps {
  /** The list item whose note these pictures belong to. */
  target: NoteImageTarget;
  images: readonly NoteImage[];
}

/**
 * Pictures for a note, added and removed from the form that edits it.
 *
 * A picture is written the moment it is picked rather than waiting for Save:
 * the copy and its row are already durable, so a picture is never a draft that
 * a restart, a crash or an abandoned form could lose. The note's text keeps
 * saving with the form, and the caption says so.
 */
export function NoteImagesEditor({ target, images }: NoteImagesEditorProps) {
  const t = useStrings();
  const { palette } = useAppTheme();
  const { add, remove, busy, error, available } = useNoteImages(target, images.length);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [pendingRemoval, setPendingRemoval] = useState<string | null>(null);

  const atLimit = images.length >= MAX_NOTE_IMAGES;
  const limitMessage = t.imageLimitReached.replace('{count}', String(MAX_NOTE_IMAGES));

  // The × only asks; the removal happens from the app's own confirmation sheet.
  const askRemove = (imageId: string) => setPendingRemoval(imageId);

  const pick = (source: NoteImageSource) => {
    void add(source);
  };

  return (
    <View className="mt-3">
      <NoteImageGallery
        images={images}
        size={84}
        onRemove={askRemove}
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
          if (pendingRemoval) void remove(pendingRemoval);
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
