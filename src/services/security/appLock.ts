import * as LocalAuthentication from 'expo-local-authentication';

/**
 * The device's own lock, used as the app's lock.
 *
 * The database holds a household's money, so opening the app should ask for the
 * same thing unlocking the phone asks for. Nothing is stored here: the check is
 * the OS's, which means no PIN of our own to lose, and no secret to keep.
 */
export interface LockAvailability {
  /** The device has a fingerprint or face sensor. */
  hardware: boolean;
  /** The user has enrolled a fingerprint or face. */
  enrolled: boolean;
  /** What to call it in the UI: "Face ID", "Fingerprint", or null. */
  label: string | null;
}

export async function getLockAvailability(): Promise<LockAvailability> {
  try {
    const [hardware, enrolled, types] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);
    const hasFace = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
    const hasFingerprint = types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);
    return {
      hardware,
      enrolled,
      label: hasFace ? 'Face ID' : hasFingerprint ? 'Fingerprint' : null,
    };
  } catch {
    // A device without the module (web, an old build) simply offers no lock.
    return { hardware: false, enrolled: false, label: null };
  }
}

/**
 * Asks the OS to authenticate the device owner. The device passcode is allowed
 * as a fallback so a wet finger or a covered face never locks someone out of
 * their own records.
 */
export async function authenticateOwner(reason: string): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: reason,
      cancelLabel: 'Cancel',
      disableDeviceFallback: false,
      fallbackLabel: 'Use device passcode',
    });
    return result.success;
  } catch {
    return false;
  }
}
