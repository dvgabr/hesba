import * as ImagePicker from 'expo-image-picker';

export type NoteImageSource = 'library' | 'camera';

/**
 * Opens the system picker for a note picture.
 *
 * Returns the picked asset, `null` when the user backs out, or `'denied'` when
 * the camera permission was refused. Only the camera asks for permission: the
 * library picker is the system's own sheet and needs none of its own.
 */
export async function pickNoteImage(
  source: NoteImageSource,
): Promise<ImagePicker.ImagePickerAsset | 'denied' | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return 'denied';
  }
  const options = { mediaTypes: ['images' as const], quality: 0.7, exif: false };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) return null;
  return result.assets[0] ?? null;
}
