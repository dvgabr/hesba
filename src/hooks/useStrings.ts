import { strings } from '@/localization';

/** The app has one fixed UI language; this hook keeps screens decoupled from it. */
export function useStrings() {
  return strings;
}
