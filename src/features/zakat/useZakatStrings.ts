import { useLanguage } from '@/hooks/useStrings';
import { getZakatStrings, type ZakatStrings } from '@/localization/zakat';

/** Dictionary for the active language, same switch as the rest of the app. */
export function useZakatStrings(): ZakatStrings {
  return getZakatStrings(useLanguage());
}
