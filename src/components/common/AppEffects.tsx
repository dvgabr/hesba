import { useEffect } from 'react';

import { colorScheme } from 'nativewind';

import { usePreferencesStore } from '@/store/preferences';

/** Applies the persisted theme. The app intentionally has one fixed language. */
export function AppEffects() {
  const theme = usePreferencesStore((state) => state.theme);

  useEffect(() => {
    colorScheme.set(theme);
  }, [theme]);

  return null;
}
