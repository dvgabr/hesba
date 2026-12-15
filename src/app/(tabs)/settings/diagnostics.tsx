import { useCallback, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import { AppText, Card, ListRow, PrimaryButton, Screen, ScreenHeader, StatePanel } from '@/components/common';
import { COLORS } from '@/theme';
import { clearErrorLog, readErrorLog, type ErrorEntry } from '@/services/errorLog';

function when(at: number): string {
  const date = new Date(at);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

/**
 * What the app recorded when something failed.
 *
 * Without a crash reporter this is the only way to see a real-device failure:
 * the message, where it happened and when. It stays on the device and can be
 * cleared by the owner.
 */
export default function DiagnosticsScreen() {
  const [entries, setEntries] = useState<ErrorEntry[] | null>(null);

  const load = useCallback(async () => {
    setEntries(await readErrorLog());
  }, []);

  useEffect(() => {
    // Reading the log on mount is what this screen is for.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const clear = () => {
    Alert.alert('Clear the error log', 'The recorded errors are deleted from this device.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: () => {
          void clearErrorLog().then(load);
        },
      },
    ]);
  };

  return (
    <Screen>
      <ScreenHeader title="Diagnostics" subtitle="Errors this device recorded" eyebrow="Settings" />
      {entries === null ? null : entries.length === 0 ? (
        <StatePanel
          kind="neutral"
          icon="checkmark-circle-outline"
          title="No errors recorded"
          message="The app has not logged a failure on this device."
        />
      ) : (
        <>
          <Card className="mb-4" padded={false}>
            {entries.map((entry, index) => (
              <ListRow
                key={entry.id}
                icon="alert-circle-outline"
                tint={COLORS.rose}
                title={entry.message}
                subtitle={`${when(entry.at)}${entry.context ? ` · ${entry.context.slice(0, 80)}` : ''}`}
                showChevron={false}
                divided={index < entries.length - 1}
              />
            ))}
          </Card>
          <View className="mb-6">
            <PrimaryButton label="Clear the log" variant="secondary" onPress={clear} />
          </View>
        </>
      )}
      <AppText variant="caption" muted className="mb-6">
        Nothing here is sent anywhere. Copy a line if you need to report it.
      </AppText>
    </Screen>
  );
}
