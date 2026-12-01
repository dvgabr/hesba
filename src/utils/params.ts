/** Expo Router params can be strings, arrays, or absent. */
export function paramValue(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}
