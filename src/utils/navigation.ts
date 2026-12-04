import { router, type Href } from 'expo-router';

/**
 * Deterministic back navigation for stack screens.
 *
 * `router.back()` only works when the previous route is still in the current
 * navigator, which is not guaranteed when a form is opened from another tab or
 * from a deep link. `dismissTo` pops the stack to a known parent and falls back
 * to replacing the current screen, so every detail/form screen lands somewhere
 * valid.
 */
export function goBackTo(target: Href): void {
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
