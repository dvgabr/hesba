import { useEffect, useState } from 'react';

/**
 * Returns `value` once it has stopped changing for `delay` milliseconds.
 *
 * Quick add parses on every keystroke, and parsing now consults the product
 * catalogue to decide where one item ends and the next begins. Waiting for a
 * short pause keeps typing responsive on an older phone without ever showing a
 * preview that is older than that pause.
 */
export function useDebouncedValue<T>(value: T, delay = 180): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
