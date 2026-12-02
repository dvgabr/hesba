import { getStrings } from '@/localization';
import { usePreferencesStore } from '@/store/preferences';
import type { Language } from '@/types';

/** Active UI language; persisted with the other preferences. */
export function useLanguage(): Language {
  return usePreferencesStore((state) => state.language);
}

/** True when the active UI language is written right to left. */
export function useIsRtl(): boolean {
  return useLanguage() === 'ar';
}

/** Dictionary for the active language. Screens re-render when it changes. */
export function useStrings() {
  return getStrings(useLanguage());
}
