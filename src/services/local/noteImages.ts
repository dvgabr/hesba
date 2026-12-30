import { Directory, File, Paths } from 'expo-file-system';

import { NOTE_IMAGE_DIRECTORY, noteImageExtension, noteImageFileName } from '@/utils/noteImages';

/**
 * The app's own copy of the pictures attached to product notes.
 *
 * The picker hands back a temporary file: Android clears it and iOS deletes it
 * with the app's cache, so a note that kept only that uri would lose its picture
 * on the next launch. Every picture is copied into the document directory
 * first, which is what makes it survive a restart.
 */

function noteImageDirectory(): Directory {
  return new Directory(Paths.document, NOTE_IMAGE_DIRECTORY);
}

/**
 * Absolute uri for a stored picture. Resolved fresh on every read rather than
 * stored, because the document directory moves between installs on iOS.
 */
export function noteImageUri(fileName: string): string {
  return new File(noteImageDirectory(), fileName).uri;
}

/** Copies a picked picture into the app's folder and returns its file name. */
export async function storeNoteImage(
  id: string,
  sourceUri: string,
  mimeType?: string | null,
): Promise<{ fileName: string }> {
  const directory = noteImageDirectory();
  if (!directory.exists) directory.create();

  const fileName = noteImageFileName(id, noteImageExtension(sourceUri, mimeType));
  const destination = new File(directory, fileName);
  if (destination.exists) destination.delete();

  await new File(sourceUri).copy(destination);
  return { fileName };
}

/**
 * Best effort: a picture that is already gone is not an error. Only ever called
 * once the row that named the file is gone, so a file left behind is unused
 * space rather than a note that points at nothing.
 */
export function deleteNoteImageFiles(fileNames: readonly string[]): void {
  if (fileNames.length === 0) return;
  const directory = noteImageDirectory();
  for (const fileName of fileNames) {
    try {
      const file = new File(directory, fileName);
      if (file.exists) file.delete();
    } catch {
      // A picture the system already removed leaves nothing to clean up.
    }
  }
}

/**
 * Deletes pictures in the folder that no stored row points at any more. Run at
 * startup: a file whose row went away with a product, a list item or a whole
 * list would otherwise sit on the device for ever.
 */
export function pruneNoteImageFiles(referenced: ReadonlySet<string>): void {
  const directory = noteImageDirectory();
  try {
    if (!directory.exists) return;
    for (const entry of directory.list()) {
      if (referenced.has(entry.name)) continue;
      try {
        (entry as File).delete();
      } catch {
        // A file the system already removed needs no second delete.
      }
    }
  } catch {
    // An unreadable folder leaves the pictures alone; the next launch retries.
  }
}
