import { View } from 'react-native';

import { NoteImagesPicker } from './NoteImagesPicker';
import { useNoteImages, type NoteImageTarget } from '@/features/notes/useNoteImages';
import type { NoteImage } from '@/types';

interface NoteImagesEditorProps {
  /** The list item whose note these pictures belong to. */
  target: NoteImageTarget;
  images: readonly NoteImage[];
}

/**
 * Pictures for an already-saved note, added and removed from the form that
 * edits it.
 *
 * A picture is written the moment it is picked rather than waiting for Save:
 * the copy and its row are already durable, so a picture is never a draft that
 * a restart, a crash or an abandoned form could lose. Forms without a saved
 * record use `NoteImagesPicker` with `useNoteImageDrafts` instead.
 */
export function NoteImagesEditor({ target, images }: NoteImagesEditorProps) {
  const { add, remove, busy, error, available } = useNoteImages(target, images.length);

  return (
    <View className="mt-3">
      <NoteImagesPicker
        images={images}
        onAdd={add}
        onRemove={remove}
        busy={busy}
        error={error}
        available={available}
        testID="note-images-editor"
      />
    </View>
  );
}
