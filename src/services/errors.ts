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

export function friendlyError(error: unknown, fallback = 'Something went wrong'): string {
  const appError = toAppError(error, fallback);

  switch (appError.code) {
    case 'storage/unavailable':
      return 'Device storage is unavailable. Free some space and try again.';
    case 'purchase/missing':
      return 'This shopping list item no longer exists.';
    default:
      return appError.message || fallback;
  }
}

/** Backwards-compatible alias used by feature repositories. */
export const errorMessage = friendlyError;
