import { Platform } from 'react-native';

/**
 * Blocks screenshots and screen recording while the app is open.
 *
 * The records are a household's whole financial life, and the app switcher
 * shows the last screen as a preview. A screenshot or a screen recording of the
 * balances screen is the easiest way for that to leak.
 *
 * The native module is loaded lazily and every failure is swallowed: the web
 * build and a binary that predates the module must start normally, just without
 * the guard. Android applies `FLAG_SECURE`; iOS hides the content from captures
 * and from the app switcher.
 */
let blocked = false;

export async function enableScreenCaptureGuard(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const screenCapture = await import('expo-screen-capture');
    await screenCapture.preventScreenCaptureAsync();
    blocked = true;
    return true;
  } catch {
    return false;
  }
}

/** Whether the guard is active; the privacy screen can say so. */
export function isScreenCaptureBlocked(): boolean {
  return blocked;
}
