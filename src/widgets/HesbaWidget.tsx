import type { HesbaWidgetHandle } from './types';

/**
 * Web (and every platform without a widget runtime) has no home-screen
 * widgets. Keeping a no-op module means the app can publish snapshots
 * unconditionally and TypeScript still resolves the import.
 */
const noopWidget: HesbaWidgetHandle = {
  updateSnapshot() {},
  reload() {},
};

export default noopWidget;
