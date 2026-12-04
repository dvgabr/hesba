import { getStrings } from '@/localization';
import { useAppConfigContext } from '@/providers/AppConfigProvider';
import { usePreferencesStore } from '@/store/preferences';
import type { Language } from '@/types';

/** Active UI language; resolved once at the root configuration provider. */
export function useLanguage(): Language {
  const config = useAppConfigContext();
  return config?.language ?? usePreferencesStore.getState().language;
}

/** True when the active UI language is written right to left. */
export function useIsRtl(): boolean {
  const config = useAppConfigContext();
  const fallback = usePreferencesStore((state) => state.language) === 'ar';
  return config ? config.isRtl : fallback;
}

/** Dictionary for the active language. Screens re-render when it changes. */
export function useStrings() {
  const config = useAppConfigContext();
  return config ? config.strings : getStrings(usePreferencesStore.getState().language);
}
