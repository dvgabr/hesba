import { useCallback, useEffect, useRef, useState } from 'react';

import { Platform } from 'react-native';

import { pickNoteImage, type NoteImageSource } from './pickNoteImage';
import { friendlyError } from '@/services/errors';
import { deleteNoteImageFiles, storeNoteImage } from '@/services/local/noteImages';
import { useStrings } from '@/hooks/useStrings';
import { useSessionStore } from '@/store/session';
import { createId } from '@/utils/id';
import { MAX_NOTE_IMAGES } from '@/utils/noteImages';
import type { NoteImage } from '@/types';

export interface NoteImageDrafts {
  /** Current pictures, existing ones first and newly picked ones after. */
  images: NoteImage[];
  /** Picks a picture, copies it into the app and adds it to the list. */
  add: (source: NoteImageSource) => Promise<void>;
  /** Drops a picture; a newly picked one also has its file removed at once. */
  remove: (imageId: string) => void;
  /** Keeps the current pictures and stops tracking them as uncommitted. */
  commit: () => void;
  /** Deletes the files of newly picked pictures that were never saved. */
  discard: () => void;
  busy: boolean;
  error: string | null;
  available: boolean;
}

/**
 * Pictures for a note that is still being edited on a form.
 *
 * A form without a saved record cannot attach rows yet, so each picked picture
 * is copied into the app's folder immediately and held in this list until the
 * form saves. The files of pictures that are never committed are removed when
 * the screen discards them or unmounts. Existing pictures passed in stay put on
 * discard: removing one of those is the repository's job once the form saves.
 */
export function useNoteImageDrafts(initialImages: readonly NoteImage[] = []): NoteImageDrafts {
  const t = useStrings();
  const uid = useSessionStore((state) => state.session?.uid ?? '');
  const [images, setImages] = useState<NoteImage[]>(() => [...initialImages]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const imagesRef = useRef<NoteImage[]>(images);
  const stagedRef = useRef<Set<string>>(new Set());
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const saveError = t.saveError;

  useEffect(() => {
    const staged = stagedRef.current;
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (staged.size > 0) {
        deleteNoteImageFiles([...staged]);
        staged.clear();
      }
    };
  }, []);

  const add = useCallback(
    async (source: NoteImageSource) => {
      if (busyRef.current) return;
      setError(null);
      if (Platform.OS === 'web') {
        setError(t.noteImagesMobileOnly);
        return;
      }
      if (imagesRef.current.length >= MAX_NOTE_IMAGES) {
        setError(t.imageLimitReached.replace('{count}', String(MAX_NOTE_IMAGES)));
        return;
      }

      busyRef.current = true;
      setBusy(true);
      let copied: string | null = null;
      try {
        const asset = await pickNoteImage(source);
        if (asset === 'denied') {
          if (mountedRef.current) setError(t.cameraPermissionNeeded);
          return;
        }
        if (!asset || !mountedRef.current) return;

        const id = createId();
        const stored = await storeNoteImage(id, asset.uri, asset.mimeType);
        copied = stored.fileName;
        if (!mountedRef.current) {
          deleteNoteImageFiles([copied]);
          copied = null;
          return;
        }

        const row: NoteImage = {
          id,
          fileName: stored.fileName,
          width: asset.width ?? 0,
          height: asset.height ?? 0,
          createdAt: Date.now(),
          createdBy: uid,
        };
        stagedRef.current.add(stored.fileName);
        copied = null;
        const next = [...imagesRef.current, row];
        imagesRef.current = next;
        setImages(next);
      } catch (cause) {
        // The copy may have landed before the list update failed: do not keep it.
        if (copied) deleteNoteImageFiles([copied]);
        if (mountedRef.current) setError(friendlyError(cause, saveError));
      } finally {
        busyRef.current = false;
        if (mountedRef.current) setBusy(false);
      }
    },
    [saveError, t, uid],
  );

  const remove = useCallback((imageId: string) => {
    const target = imagesRef.current.find((image) => image.id === imageId);
    if (!target) return;
    const next = imagesRef.current.filter((image) => image.id !== imageId);
    imagesRef.current = next;
    setImages(next);
    if (stagedRef.current.delete(target.fileName)) {
      deleteNoteImageFiles([target.fileName]);
    }
  }, []);

  const commit = useCallback(() => {
    stagedRef.current.clear();
  }, []);

  const discard = useCallback(() => {
    const files = new Set(stagedRef.current);
    stagedRef.current.clear();
    if (files.size > 0) deleteNoteImageFiles([...files]);
    const next = imagesRef.current.filter((image) => !files.has(image.fileName));
    imagesRef.current = next;
    setImages(next);
  }, []);

  return {
    images,
    add,
    remove,
    commit,
    discard,
    busy,
    error,
    available: Platform.OS !== 'web',
  };
}
