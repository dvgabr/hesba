export class AppError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'AppError';
    this.code = code;
  }
}

interface ErrorLike {
  code?: unknown;
  message?: unknown;
}

export function toAppError(error: unknown, fallback = 'Something went wrong'): AppError {
  if (error instanceof AppError) return error;

  const candidate = error as ErrorLike | null;
  const code = typeof candidate?.code === 'string' ? candidate.code : 'unknown';
  const message =
    typeof candidate?.message === 'string' && candidate.message.length > 0
      ? candidate.message
      : fallback;

  return new AppError(code, message);
}

/** Codes the UI has a translated message for. */
export type ErrorCode = 'storage/unavailable' | 'purchase/missing';

export type ErrorDictionary = Record<ErrorCode, string>;

/**
 * Maps a failure to the active language. Repositories throw AppError with an
 * English message; showing that message in an Arabic screen left the only
 * error text a user ever sees in the wrong language.
 */
export function friendlyError(
  error: unknown,
  fallback = 'Something went wrong',
  dictionary?: ErrorDictionary,
): string {
  const appError = toAppError(error, fallback);
  const translated = dictionary?.[appError.code as ErrorCode];
  if (translated) return translated;
  return appError.message || fallback;
}

/** Backwards-compatible alias used by feature repositories. */
export const errorMessage = friendlyError;
