import type { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';

type SpeechModule = typeof ExpoSpeechRecognitionModule;

/**
 * Returns the native/web recognition module only when it is actually usable.
 *
 * `import('expo-speech-recognition')` can succeed while the native module is
 * missing: Expo Go, a binary built before the dependency was added, or remote
 * JS debugging can all resolve the package with an empty module object. Calling
 * `addListener` on that object crashes with
 * "Cannot read property 'addListener' of undefined", so every consumer goes
 * through this guard and reports voice input as unavailable instead.
 */
export function getSpeechModule(pkg: unknown): SpeechModule | null {
  if (!pkg || typeof pkg !== 'object') return null;
  const module = (pkg as { ExpoSpeechRecognitionModule?: unknown }).ExpoSpeechRecognitionModule;
  if (!module || typeof module !== 'object') return null;
  const candidate = module as Partial<SpeechModule>;
  if (typeof candidate.addListener !== 'function' || typeof candidate.start !== 'function') {
    return null;
  }
  return candidate as SpeechModule;
}
