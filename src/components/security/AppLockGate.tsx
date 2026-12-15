import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, View } from 'react-native';

import { AppText } from '@/components/common/AppText';
import { IconBadge } from '@/components/common/IconBadge';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { authenticateOwner, getLockAvailability } from '@/services/security/appLock';
import { usePreferencesStore } from '@/store/preferences';

/** How long the app may sit in the background before it asks again. */
const RELOCK_AFTER_MS = 60_000;

/**
 * Asks for the device's own lock before the records are readable.
 *
 * The whole database is a household's money, so the app opens the same way the
 * phone does. It runs on launch and again when the app has been in the
 * background for a minute, which covers the case that matters: someone picking
 * up an unlocked phone.
 */
export function AppLockGate({ children }: { children: ReactNode }) {
  const appLock = usePreferencesStore((state) => state.appLock);
  const [unlocked, setUnlocked] = useState(!appLock);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const backgroundAt = useRef<number | null>(null);

  const unlock = useCallback(async () => {
    if (!appLock) {
      setUnlocked(true);
      return;
    }
    setUnlocked(false);
    setBusy(true);
    setMessage(null);
    try {
      const support = await getLockAvailability();
      if (!support.hardware || !support.enrolled) {
        // Nothing to ask with: let the owner in rather than lock them out.
        setUnlocked(true);
        return;
      }
      const ok = await authenticateOwner('Unlock Hesba');
      setUnlocked(ok);
      if (!ok) setMessage('Hesba stays locked until the device is unlocked.');
    } catch {
      setUnlocked(false);
      setMessage('The device lock could not be used. Try again.');
    } finally {
      setBusy(false);
    }
  }, [appLock]);

  // Locked on launch, and whenever the switch is turned on.
  useEffect(() => {
    // Asking for the device lock on launch is the whole point of this effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void unlock();
  }, [unlock]);

  // A minute in the background is long enough that the phone may have changed
  // hands; a quick app switch is not.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') {
        backgroundAt.current = Date.now();
        return;
      }
      if (state !== 'active') return;
      const since = backgroundAt.current;
      backgroundAt.current = null;
      if (appLock && since !== null && Date.now() - since > RELOCK_AFTER_MS) {
        setUnlocked(false);
      }
    });
    return () => subscription.remove();
  }, [appLock]);

  if (!appLock || unlocked) return children;

  return (
    <View className="flex-1 items-center justify-center gap-4 bg-surface px-8">
      <IconBadge icon="lock-closed-outline" color="#73a89a" size="lg" />
      <AppText variant="heading" className="text-center">
        Hesba is locked
      </AppText>
      <AppText variant="caption" muted className="text-center">
        Unlock with the same fingerprint, face or passcode you use for the phone.
      </AppText>
      {message ? (
        <AppText variant="caption" muted className="text-center">
          {message}
        </AppText>
      ) : null}
      <PrimaryButton
        label={busy ? 'Waiting for the device' : 'Unlock'}
        icon="lock-open-outline"
        loading={busy}
        onPress={() => void unlock()}
        testID="app-lock-unlock"
      />
    </View>
  );
}
