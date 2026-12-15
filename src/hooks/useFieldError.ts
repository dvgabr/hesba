import { useCallback } from 'react';

import { translateValidationMessage } from '@/localization/validation';
import { useLanguage } from './useStrings';

/**
 * Turns a Zod field message into the active language.
 *
 * Every form field shows `error={fieldError(form.formState.errors.x?.message)}`
 * so an Arabic form never answers in English.
 */
export function useFieldError(): (message: string | undefined) => string | undefined {
  const language = useLanguage();
  return useCallback(
    (message: string | undefined) => translateValidationMessage(message, language),
    [language],
  );
}
