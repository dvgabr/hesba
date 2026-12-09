import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';

import {
  permissionStateFromResponse,
  webPermissionState,
  type VoicePermissionState,
  type WebPermissionLike,
} from '@/features/quick-add/permission';
import { getSpeechModule } from '@/features/quick-add/speechModule';
import { spokenNumbersToDigits } from '@/utils/spokenNumbers';

export type VoiceInputError = 'permission' | 'unavailable' | 'no-speech' | 'network' | 'unknown';

type SpeechRecognitionPackage = typeof import('expo-speech-recognition');

/**
 * Recognition listens in Egyptian Arabic by default: dictation in this
 * household is Arabic, and an `en-US` engine mangles Arabic words (and vice
 * versa). A transcript read in the wrong language comes back as noise, not as
 * a translation, so the two engines are offered as a choice instead of being
 * guessed at: the screen shows a small Arabic/English switch while the
 * microphone is available. The parser accepts either language.
 */
export const VOICE_LOCALES = ['ar-EG', 'en-US'] as const;
export type VoiceLocale = (typeof VOICE_LOCALES)[number];
const DEFAULT_VOICE_LOCALE: VoiceLocale = 'ar-EG';

/** Which recognition engine answered, when the platform says. */
export type VoiceEngine = 'on-device' | 'online';

/**
 * The native module only exists in a development/production build. Expo Go and
 * any binary built without `expo-speech-recognition` throw while the package is
 * evaluated, so it is imported lazily and the failure is treated as
 * "not available" instead of crashing the screen or the app.
 */
let packagePromise: Promise<SpeechRecognitionPackage | null> | null = null;

function loadSpeechRecognition(): Promise<SpeechRecognitionPackage | null> {
  if (!packagePromise) {
    packagePromise = import('expo-speech-recognition').catch(() => null);
  }
  return packagePromise;
}

function mapError(code: string): VoiceInputError | null {
  if (code === 'aborted') return null;
  if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
    return 'permission';
  }
  if (code === 'language-not-supported') return 'unavailable';
  if (code === 'no-speech' || code === 'speech-timeout') return 'no-speech';
  if (code === 'network') return 'network';
  return 'unknown';
}

/**
 * Reads the real browser microphone permission. The web implementation of
 * `expo-speech-recognition` returns a dummy "granted" response, so the Web
 * Permissions API is the only way to tell a blocked microphone apart from one
 * that will still prompt.
 */
async function readWebPermission(): Promise<WebPermissionLike> {
  if (Platform.OS !== 'web') return 'unknown';
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) return 'unknown';
  try {
    const status = await navigator.permissions.query({
      name: 'microphone' as PermissionName,
    });
    return status.state as WebPermissionLike;
  } catch {
    return 'unknown';
  }
}

interface UseVoiceInputOptions {
  /** Called with the final transcript as a new quick-add line. */
  onTranscript: (transcript: string) => void;
}

/**
 * Thin wrapper around `expo-speech-recognition` for quick add.
 *
 * Permissions are checked without prompting when the screen opens, requested
 * on the first microphone tap, and re-checked after a denial so the UI can
 * either offer a retry or point at the system/browser settings when the OS will
 * no longer ask. Interim text is streamed for feedback and spoken number words
 * ("fifty", "خمسين") are converted to digits before the final transcript is
 * handed to the caller.
 */
export function useVoiceInput({ onTranscript }: UseVoiceInputOptions) {
  const [speech, setSpeech] = useState<SpeechRecognitionPackage | null>(null);
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<VoiceInputError | null>(null);
  const [permission, setPermission] = useState<VoicePermissionState>('unknown');
  const [locale, setLocale] = useState<VoiceLocale>(DEFAULT_VOICE_LOCALE);
  const [engine, setEngine] = useState<VoiceEngine | null>(null);
  const active = useRef(false);
  const startTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onTranscriptRef = useRef(onTranscript);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  const clearStartTimer = useCallback(() => {
    if (startTimer.current) {
      clearTimeout(startTimer.current);
      startTimer.current = null;
    }
  }, []);

  const refreshPermission = useCallback(async () => {
    if (Platform.OS === 'web') {
      setPermission(webPermissionState(await readWebPermission()));
      return;
    }
    const module = getSpeechModule(speech);
    if (!module) return;
    try {
      const result = await module.getPermissionsAsync();
      setPermission(permissionStateFromResponse(result));
    } catch {
      // Leave the previous state; the next tap re-checks anyway.
    }
  }, [speech]);

  // Resolve the optional native package once per screen mount. This also seeds
  // the permission state without showing a prompt.
  useEffect(() => {
    let mounted = true;
    void loadSpeechRecognition().then(async (loaded) => {
      if (!mounted || !loaded) return;
      const module = getSpeechModule(loaded);
      if (!module) {
        // The package resolved but the native module is missing (Expo Go, an
        // older build, or remote debugging). Stay usable: voice reports itself
        // as unavailable instead of touching an undefined method.
        setSupported(false);
        return;
      }
      setSpeech(loaded);
      try {
        setSupported(module.isRecognitionAvailable());
      } catch {
        setSupported(false);
      }

      if (Platform.OS === 'web') {
        const state = webPermissionState(await readWebPermission());
        if (mounted) setPermission(state);
        return;
      }

      try {
        const result = await module.getPermissionsAsync();
        if (mounted) setPermission(permissionStateFromResponse(result));
      } catch {
        // Leave the state as unknown.
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const module = getSpeechModule(speech);
    if (!module) return;

    const startSubscription = module.addListener('start', () => {
      clearStartTimer();
      active.current = true;
      setListening(true);
      setError(null);
    });

    const endSubscription = module.addListener('end', () => {
      clearStartTimer();
      active.current = false;
      setListening(false);
      setInterim('');
    });

    const resultSubscription = module.addListener('result', (event) => {
      const transcript = event.results[0]?.transcript?.trim() ?? '';
      if (!transcript) return;
      const normalized = spokenNumbersToDigits(transcript);
      if (event.isFinal) {
        setInterim('');
        onTranscriptRef.current(normalized);
      } else {
        setInterim(normalized);
      }
    });

    const errorSubscription = module.addListener('error', (event) => {
      clearStartTimer();
      active.current = false;
      setListening(false);
      setInterim('');
      const mapped = mapError(event.error);
      // `aborted` intentionally leaves an existing message in place; it is also
      // emitted by the teardown path when the screen closes.
      if (mapped) setError(mapped);
      // A permission error means the platform may have just turned the prompt
      // into a permanent block; refresh so the UI offers the right next step.
      if (mapped === 'permission') void refreshPermission();
    });

    return () => {
      startSubscription.remove();
      endSubscription.remove();
      resultSubscription.remove();
      errorSubscription.remove();
    };
  }, [clearStartTimer, refreshPermission, speech]);

  // Abort recognition when the screen closes.
  useEffect(() => {
    const module = getSpeechModule(speech);
    if (!module) return;
    return () => {
      clearStartTimer();
      if (!active.current) return;
      try {
        module.abort();
      } catch {
        // The module may already be gone during teardown.
      }
    };
  }, [clearStartTimer, speech]);

  const start = useCallback(async () => {
    if (listening) return;
    const loaded = speech ?? (await loadSpeechRecognition());
    const module = getSpeechModule(loaded);
    if (!module) {
      setError('unavailable');
      return;
    }

    let available = false;
    try {
      available = module.isRecognitionAvailable();
    } catch {
      available = false;
    }
    if (!available) {
      setError('unavailable');
      return;
    }

    setError(null);

    if (Platform.OS === 'web') {
      // Browsers prompt as part of `start()`, so nothing is requested here.
      // When the microphone was blocked, re-read the live browser state first:
      // the user may have allowed it from the site settings in the meantime.
      if (permission === 'blocked') {
        const live = webPermissionState(await readWebPermission());
        if (live !== 'unknown') setPermission(live);
        if (live === 'blocked') {
          setError('permission');
          return;
        }
      }
    } else {
      let current: { granted: boolean; canAskAgain: boolean } | null = null;
      try {
        current = await module.getPermissionsAsync();
      } catch {
        current = null;
      }

      if (!current?.granted) {
        if (current && !current.canAskAgain) {
          setPermission('blocked');
          setError('permission');
          return;
        }

        let requested: { granted: boolean; canAskAgain: boolean } | null = null;
        try {
          requested = await module.requestPermissionsAsync();
        } catch {
          requested = null;
        }

        if (!requested?.granted) {
          setPermission(requested ? permissionStateFromResponse(requested) : 'denied');
          setError('permission');
          return;
        }
      }
      setPermission('granted');
    }

    const startOptions = {
      lang: locale,
      interimResults: true,
      // Keep the microphone open for the whole sentence: a five-item trip is
      // spoken in one go and the screen stops it, instead of one tap per item.
      continuous: true,
      maxAlternatives: 1,
    };
    try {
      // Ask for on-device recognition first: the privacy screen says nothing is
      // uploaded, and the platform service does upload the audio. The screen
      // says which engine is running, so the difference is never silent.
      let onDevice = false;
      try {
        onDevice = module.supportsOnDeviceRecognition?.() ?? false;
      } catch {
        onDevice = false;
      }
      try {
        if (!onDevice) throw new Error('on-device recognition is not available');
        module.start({ ...startOptions, requiresOnDeviceRecognition: true });
        setEngine('on-device');
      } catch {
        // Not every device ships an on-device model; fall back to the engine.
        module.start(startOptions);
        setEngine('online');
      }
      // Some engines accept `start()` and then stay silent forever (for
      // example when the call is not tied to a real user gesture). Fail with
      // an actionable message instead of leaving the button looking idle.
      clearStartTimer();
      startTimer.current = setTimeout(() => {
        if (active.current) return;
        setError((current) => current ?? 'unavailable');
        try {
          module.abort();
        } catch {
          // Ignore teardown races.
        }
      }, 6000);
    } catch {
      setError('unavailable');
    }
  }, [clearStartTimer, listening, locale, permission, speech]);

  const stop = useCallback(() => {
    const module = getSpeechModule(speech);
    if (!module) {
      setListening(false);
      return;
    }
    try {
      module.stop();
    } catch {
      setListening(false);
    }
  }, [speech]);

  const clearError = useCallback(() => setError(null), []);

  const openSettings = useCallback(async () => {
    if (Platform.OS === 'web') return;
    try {
      await Linking.openSettings();
    } catch {
      // Not every platform exposes an app settings deep link.
    }
  }, []);

  return {
    supported,
    listening,
    interim,
    error,
    engine,
    /** True while the platform engine is doing the listening, not the device. */
    online: engine === 'online',
    locale,
    setLocale,
    permission,
    permissionBlocked: permission === 'blocked',
    canOpenSettings: Platform.OS !== 'web',
    start,
    stop,
    openSettings,
    clearError,
  };
}
