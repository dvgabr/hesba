import { useCallback, useState } from 'react';

import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { setProductImage } from '@/features/products/repository';
import { friendlyError } from '@/services/errors';
import { deleteNoteImageFiles, storeNoteImage } from '@/services/local/noteImages';
import { useStrings } from '@/hooks/useStrings';
import { useSessionStore } from '@/store/session';
import { createId } from '@/utils/id';

export type ProductImageSource = 'library' | 'camera';

export interface ProductImageControls {
  /** Picks a picture, copies it in and makes it the product's picture. */
  pick: (source: ProductImageSource) => Promise<void>;
  /** Clears the picture and deletes its file. */
  clear: () => Promise<void>;
  busy: boolean;
  error: string | null;
  available: boolean;
}

/**
 * The product's one picture: set, replace or remove.
 *
 * Same order as the note pictures: the new file is copied in before the row
 * names it, and the previous file is deleted only after the row stopped naming
 * it, so a failed write never leaves a product pointing at a missing file.
 */
export function useProductImage(productId: string | undefined): ProductImageControls {
  const t = useStrings();
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const uid = useSessionStore((state) => state.session?.uid ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saveError = t.saveError;

  const pick = useCallback(
    async (source: ProductImageSource) => {
      if (!productId || !householdId || !uid) return;
      setError(null);
      if (Platform.OS === 'web') {
        setError(t.noteImagesMobileOnly);
        return;
      }

      setBusy(true);
      let copied: string | null = null;
      try {
        if (source === 'camera') {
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

        const stored = await storeNoteImage(createId(), asset.uri, asset.mimeType);
        copied = stored.fileName;
        const previous = await setProductImage(householdId, uid, productId, stored.fileName);
        copied = null;
        if (previous) deleteNoteImageFiles([previous]);
      } catch (cause) {
        if (copied) deleteNoteImageFiles([copied]);
        setError(friendlyError(cause, saveError));
      } finally {
        setBusy(false);
      }
    },
    [householdId, productId, saveError, t, uid],
  );

  const clear = useCallback(async () => {
    if (!productId || !householdId) return;
    setError(null);
    try {
      const previous = await setProductImage(householdId, uid, productId, null);
      if (previous) deleteNoteImageFiles([previous]);
    } catch (cause) {
      setError(friendlyError(cause, saveError));
    }
  }, [householdId, productId, saveError, uid]);

  return { pick, clear, busy, error, available: Platform.OS !== 'web' };
}
