import { useEffect } from 'react';

import { colorScheme } from 'nativewind';

import { useReminderSync } from '@/hooks/useReminderSync';
import { useTemplateSync } from '@/hooks/useTemplateSync';
import { enableScreenCaptureGuard } from '@/services/security/screenCapture';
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

  // Financial records must not end up in a screenshot or the app switcher.
  // The module is absent on web and in an older binary; the guard then no-ops.
  useEffect(() => {
    void enableScreenCaptureGuard();
  }, []);

  return null;
}
