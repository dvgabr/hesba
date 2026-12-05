export type VoicePermissionState = 'unknown' | 'granted' | 'denied' | 'blocked';

export interface PermissionLike {
  granted: boolean;
  canAskAgain: boolean;
}

/**
 * Maps an `expo-speech-recognition` permission response to the state the UI
 * needs. `denied` can still be requested again; `blocked` means the OS will no
 * longer show a prompt and the user has to change it in system settings.
 */
export function permissionStateFromResponse(
  response: PermissionLike | null | undefined,
): VoicePermissionState {
  if (!response) return 'unknown';
  if (response.granted) return 'granted';
  return response.canAskAgain ? 'denied' : 'blocked';
}

/** The browser's `PermissionStatus.state` values relevant to the microphone. */
export type WebPermissionLike = 'granted' | 'denied' | 'prompt' | 'unknown';

/**
 * Browsers never let a page reopen their own permission prompt after a denial,
 * so a denied microphone is reported as blocked and the UI points at the site
 * settings instead of a retry.
 */
export function webPermissionState(state: WebPermissionLike): VoicePermissionState {
  if (state === 'granted') return 'granted';
  if (state === 'denied') return 'blocked';
  return 'unknown';
}
