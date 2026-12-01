import { useEffect } from 'react';

import { router } from 'expo-router';

import { AppText, Screen, StatePanel } from '@/components/common';
import { useStrings } from '@/hooks/useStrings';
import { useSessionStore } from '@/store/session';

export default function EntryScreen() {
  const t = useStrings();
  const ready = useSessionStore((state) => state.ready);
  const session = useSessionStore((state) => state.session);
  const error = useSessionStore((state) => state.error);

  useEffect(() => {
    if (!ready || error) return;
    if (!session?.displayName || !session.householdId) {
      router.replace('/welcome');
      return;
    }
    router.replace('/(tabs)/home');
  }, [ready, session, error]);

  return (
    <Screen>
      {error ? (
        <StatePanel
          kind="error"
          title={t.somethingWrong}
          message={error}
          actionLabel={t.tryAgain}
          onAction={() => router.reload()}
        />
      ) : (
        <AppText variant="heading">{t.loading}</AppText>
      )}
    </Screen>
  );
}
