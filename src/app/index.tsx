import { useEffect } from 'react';

import { router } from 'expo-router';
import { View } from 'react-native';

import { AppText, Screen, Skeleton, StatePanel } from '@/components/common';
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
        <View className="mt-16 items-center gap-4">
          <Skeleton width={72} height={72} radius={24} />
          <Skeleton width={180} height={20} radius={10} />
          <Skeleton width={120} height={12} radius={6} />
          <View className="mt-6 w-full gap-3">
            <Skeleton height={88} radius={18} />
            <Skeleton height={88} radius={18} />
          </View>
          <AppText variant="caption" muted className="mt-2">
            {t.loading}
          </AppText>
        </View>
      )}
    </Screen>
  );
}
