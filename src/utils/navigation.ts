import { router, type Href } from 'expo-router';

/**
 * First real path segment of an href, ignoring group segments such as
 * `(tabs)`. It identifies the stack that owns the route: `/dues/form` and
 * `/(tabs)/dues` both resolve to `dues`.
 */
export function hrefStack(href: Href | string): string | null {
  const path = typeof href === 'string' ? href : href.pathname;
  return path.split('/').filter(Boolean).find((segment) => !segment.startsWith('(')) ?? null;
}

/**
 * Deterministic back navigation for stack screens.
 *
 * `router.back()` only works when the previous route is still in the current
 * navigator, which is not guaranteed when a form is opened from another tab or
 * from a deep link. `dismissTo` pops the stack to a known parent, so every
 * detail/form screen lands somewhere valid.
 *
 * `dismissTo` dispatches POP_TO, which only the stack that owns the target
 * handles. From the root drawer screens (About, Privacy, Contact) or from a
 * different tab's stack the action is dropped silently and the button looks
 * dead, so those targets use `navigate` instead.
 */
export function goBackTo(target: Href, options?: { from?: string }): void {
  const from = options?.from;
  if (from !== undefined && hrefStack(from) !== hrefStack(target)) {
    router.navigate(target);
    return;
  }
  router.dismissTo(target);
}

export function listDetailHref(id: string): Href {
  return { pathname: '/list/[id]', params: { id } };
}

export function productDetailHref(id: string): Href {
  return { pathname: '/product/[id]', params: { id } };
}

export function dueDetailHref(id: string): Href {
  return { pathname: '/dues/[id]', params: { id } };
}
