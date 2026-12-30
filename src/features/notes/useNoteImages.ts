import { useCallback, useState } from 'react';

import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { addItemNoteImage, removeItemNoteImage } from '@/features/shopping-lists/repository';
import { friendlyError } from '@/services/errors';
import { deleteNoteImageFiles, storeNoteImage } from '@/services/local/noteImages';
import { useStrings } from '@/hooks/useStrings';
import { useSessionStore } from '@/store/session';
import { createId } from '@/utils/id';
import { MAX_NOTE_IMAGES } from '@/utils/noteImages';

export type NoteImageSource = 'library' | 'camera';

/**
 * Which list item the pictures belong to. A catalogue product has a single
 * picture of its own instead (see `useProductImage`), so a picture added from a
 * list stays with that list item and never lands on the catalogue product.
 */
export interface NoteImageTarget {
  id: string;
  listId: string;
}

export interface NoteImages {
  /** Opens the picker, copies the picture into the app and stores its row. */
  add: (source: NoteImageSource) => Promise<void>;
  /** Removes the row first, then the file it named. */
  remove: (imageId: string) => Promise<void>;
  busy: boolean;
  error: string | null;
  /** Picking a picture needs the native picker, which the web build does not have. */
  available: boolean;
}

/**
 * Adds and removes the pictures of one note.
 *
 * Order matters in both directions. Adding copies the file first and stores the
 * row second, so a row never names a file that was not written; if the row is
 * refused, the copy is deleted again. Removing deletes the row first and the
 * file second, so a file left behind is unused space instead of a note that
 * points at nothing.
 */
export function useNoteImages(target: NoteImageTarget, count: number): NoteImages {
  const t = useStrings();
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const uid = useSessionStore((state) => state.session?.uid ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saveError = t.saveError;
  const targetId = target.id;
  const listId = target.listId;

  const add = useCallback(
    async (source: NoteImageSource) => {
      if (!targetId || !householdId || !uid) return;
      setError(null);
      if (Platform.OS === 'web') {
        setError(t.noteImagesMobileOnly);
        return;
      }
      if (count >= MAX_NOTE_IMAGES) {
        setError(t.imageLimitReached.replace('{count}', String(MAX_NOTE_IMAGES)));
        return;
      }

      setBusy(true);
      let copied: string | null = null;
      try {
        if (source === 'camera') {
          // Only the camera asks: the library picker is the system's own sheet
          // and needs no permission of its own.
          const permission = await ImagePicker.requestCameraPermissionsAsync();
          if (!permission.granted) {
            setError(t.cameraPermissionNeeded);
            return;
          }
        }
        const options = { mediaTypes: ['images' as const], quality: 0.7, exif: false };
        const result =
          source === 'camera'
            ? await ImagePicker.launchCameraAsync(options)
            : await ImagePicker.launchImageLibraryAsync(options);
        if (result.canceled) return;
        const asset = result.assets[0];
        if (!asset) return;

        const id = createId();
        const stored = await storeNoteImage(id, asset.uri, asset.mimeType);
        copied = stored.fileName;
        const row = {
          id,
          fileName: stored.fileName,
          width: asset.width ?? 0,
          height: asset.height ?? 0,
          createdAt: Date.now(),
        };
        await addItemNoteImage(householdId, listId, targetId, uid, row);
        copied = null;
      } catch (cause) {
        // The copy may have landed before the row failed: do not keep it.
        if (copied) deleteNoteImageFiles([copied]);
        setError(friendlyError(cause, saveError));
      } finally {
        setBusy(false);
      }
    },
    [count, householdId, listId, saveError, t, targetId, uid],
  );

  const remove = useCallback(
    async (imageId: string) => {
      if (!targetId || !householdId) return;
      setError(null);
      try {
        const removed = await removeItemNoteImage(householdId, listId, targetId, imageId);
        if (removed) deleteNoteImageFiles([removed.fileName]);
      } catch (cause) {
        setError(friendlyError(cause, saveError));
      }
    },
    [householdId, listId, saveError, targetId],
  );

  return { add, remove, busy, error, available: Platform.OS !== 'web' };
}
