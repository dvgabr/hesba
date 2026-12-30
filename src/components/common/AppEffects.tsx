import { useEffect } from 'react';

import { colorScheme } from 'nativewind';

import { useReminderSync } from '@/hooks/useReminderSync';
import { useTemplateSync } from '@/hooks/useTemplateSync';
import { readLocalData } from '@/services/local/db';
import { pruneNoteImageFiles } from '@/services/local/noteImages';
import { enableScreenCaptureGuard } from '@/services/security/screenCapture';
import { referencedNoteImageFiles } from '@/utils/noteImages';
import { usePreferencesStore } from '@/store/preferences';

/** Applies the persisted theme. Layout direction is handled at the root stack. */
export function AppEffects() {
  const theme = usePreferencesStore((state) => state.theme);
  // Keeps the device's scheduled reminders in step with the records.
  useReminderSync();

  // Repeating list templates make their next list as soon as the app opens.
  useTemplateSync();

  useEffect(() => {
    colorScheme.set(theme);
  }, [theme]);

  // Pictures whose note is gone (a deleted product, a deleted list item, a whole
  // deleted list, or a copy whose row was refused) would otherwise sit in the
  // pictures folder for ever. One sweep at launch keeps it honest.
  useEffect(() => {
    void readLocalData()
      .then((data) => pruneNoteImageFiles(referencedNoteImageFiles(data)))
      .catch(() => undefined);
  }, []);

  // Financial records must not end up in a screenshot or the app switcher.
  // The module is absent on web and in an older binary; the guard then no-ops.
  useEffect(() => {
    void enableScreenCaptureGuard();
  }, []);

  return null;
}
