import type { Href } from 'expo-router';

/** URL path segments without Expo Router group folders such as `(tabs)`. */
export function pathSegments(value: string): string[] {
  return value.split('/').filter((segment) => segment && !segment.startsWith('('));
}

function hrefPath(href: Href): string {
  return typeof href === 'string' ? href : href.pathname;
}

/**
 * Whether a drawer link should look selected for the current pathname.
 *
 * A tab root stays highlighted while one of its nested screens is open, while
 * shortcuts only match their exact path. Groups are ignored so `/(tabs)/list`
 * and `/list` describe the same place.
 */
export function isDrawerPathActive(
  pathname: string,
  href: Href,
  options: { exact?: boolean; tabRoot?: boolean } = {},
): boolean {
  const target = pathSegments(hrefPath(href));
  const current = pathSegments(pathname);
  if (target.length === 0) return current.length === 0;
  if (options.exact) return target.length === current.length && target.every((s, i) => current[i] === s);
  if (current.length < target.length) return false;
  const length = options.tabRoot ? target.length : Math.min(target.length, current.length);
  return target.slice(0, length).every((segment, index) => current[index] === segment);
}
