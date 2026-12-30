/**
 * Pictures attached to a product's note.
 *
 * A picture is two things: a file in the app's own folder and a row on the
 * product that names it. These helpers are the pure half (names, limits,
 * lookup); the copying and deleting lives in `services/local/noteImages.ts`,
 * and the repository stores the rows.
 */
import type { NoteImage } from '@/types';

/** Folder inside the app's document directory that holds note pictures. */
export const NOTE_IMAGE_DIRECTORY = 'note-images';

/** Which note editor a form shows: plain text or pictures. */
export type NoteMode = 'text' | 'image';

/** One note holds a handful of pictures, not an album. */
export const MAX_NOTE_IMAGES = 12;

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

const KNOWN_EXTENSIONS = new Set(['jpg', 'png', 'webp', 'gif', 'heic', 'heif']);

/**
 * Extension to save a picked picture under. The picker's mime type is the most
 * reliable signal; the uri's own extension is the fallback, and a name without
 * either is treated as a JPEG.
 */
export function noteImageExtension(uri: string, mimeType?: string | null): string {
  const fromMime = mimeType ? MIME_EXTENSIONS[mimeType.toLowerCase()] : undefined;
  if (fromMime) return fromMime;

  const path = uri.split(/[?#]/)[0] ?? '';
  const match = /\.([A-Za-z0-9]+)$/.exec(path);
  const extension = match?.[1]?.toLowerCase();
  if (!extension) return 'jpg';
  if (extension === 'jpeg') return 'jpg';
  return KNOWN_EXTENSIONS.has(extension) ? extension : 'jpg';
}

/** One file per picture, named by its row id so a name is never reused. */
export function noteImageFileName(id: string, extension: string): string {
  return `${id}.${extension}`;
}

/** A record that can hold note pictures: a product or one row of a list. */
export interface NoteImageOwner {
  noteImages?: NoteImage[];
}

/** Pictures of a record as a plain array, whether or not it has any. */
export function noteImagesOf(owner: NoteImageOwner | null | undefined): NoteImage[] {
  const rows = owner?.noteImages;
  return Array.isArray(rows) ? rows : [];
}

/**
 * Every file a stored row still points at. Anything else in the pictures folder
 * is garbage: a row that was deleted with its product, its list item or its
 * list, or a copy whose row was refused.
 */
export function referencedNoteImageFiles(data: {
  products: readonly { imageFileName?: string }[];
  items: readonly NoteImageOwner[];
  purchases?: readonly NoteImageOwner[];
  purchaseIntents?: readonly NoteImageOwner[];
}): Set<string> {
  const files = new Set<string>();
  for (const product of data.products) {
    if (product.imageFileName) files.add(product.imageFileName);
  }
  for (const item of data.items) {
    for (const image of noteImagesOf(item)) files.add(image.fileName);
  }
  for (const purchase of data.purchases ?? []) {
    for (const image of noteImagesOf(purchase)) files.add(image.fileName);
  }
  for (const intent of data.purchaseIntents ?? []) {
    for (const image of noteImagesOf(intent)) files.add(image.fileName);
  }
  return files;
}
