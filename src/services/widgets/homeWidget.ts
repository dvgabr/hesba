import type { HesbaWidgetHandle, HesbaWidgetProps } from '@/widgets/types';

type WidgetModule = { default: HesbaWidgetHandle };

let cached: HesbaWidgetHandle | null | undefined;

/**
 * Loads the widget factory on first use. `expo-widgets` requires a native
 * module that Expo Go does not ship, and importing it eagerly would abort the
 * whole app there, so the failure is contained to this lookup.
 */
function loadWidget(): HesbaWidgetHandle | null {
  if (cached !== undefined) return cached;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cached = (require('../../widgets/HesbaWidget') as WidgetModule).default;
  } catch {
    cached = null;
  }
  return cached;
}

/**
 * Hands a fresh snapshot to the device home-screen widget. Widgets only exist
 * in a development or production build, so Expo Go and the web gracefully do
 * nothing and the app itself keeps working.
 */
export function publishHomeWidget(props: HesbaWidgetProps): void {
  const widget = loadWidget();
  if (!widget) return;
  try {
    widget.updateSnapshot(props);
  } catch {
    // A missing widget runtime must never break the dashboard.
  }
}
