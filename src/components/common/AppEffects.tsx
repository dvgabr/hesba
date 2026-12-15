import { useEffect } from 'react';

import { colorScheme } from 'nativewind';

import { useReminderSync } from '@/hooks/useReminderSync';
import { useTemplateSync } from '@/hooks/useTemplateSync';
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

  return null;
}
