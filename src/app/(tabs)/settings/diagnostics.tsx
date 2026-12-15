import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, View } from 'react-native';

import { AppText, Card, ListRow, PrimaryButton, Screen, ScreenHeader, StatePanel } from '@/components/common';
import { COLORS } from '@/theme';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import { clearErrorLog, readErrorLog, type ErrorEntry } from '@/services/errorLog';
import {
  buildErrorReport,
  mailReportUrl,
  shareErrorReport,
  whatsappReportUrl,
} from '@/services/errorReport';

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
  const t = useStrings();
  const language = useLanguage();
  const [entries, setEntries] = useState<ErrorEntry[] | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  const load = useCallback(async () => {
    setEntries(await readErrorLog());
  }, []);

  useEffect(() => {
    // Reading the log on mount is what this screen is for.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const newest = entries?.[0];
  const reportText = newest ? buildErrorReport(newest, language, entries ?? []) : '';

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
          <View className="mb-4 gap-2">
            <PrimaryButton
              label={showPreview ? t.previewHide : t.previewReport}
              variant="ghost"
              icon="eye-outline"
              onPress={() => setShowPreview((open) => !open)}
              testID="diagnostics-preview"
            />
            {showPreview ? (
              <Card variant="muted">
                <AppText variant="caption" muted className="mb-1">
                  {t.previewHint}
                </AppText>
                <AppText variant="caption" selectable testID="diagnostics-report-text">
                  {reportText}
                </AppText>
              </Card>
            ) : null}
            <PrimaryButton
              label={t.sendProblem}
              icon="share-outline"
              onPress={() => {
                if (newest) void shareErrorReport(reportText);
              }}
              testID="diagnostics-share"
            />
            <PrimaryButton
              label={t.sendWhatsApp}
              variant="secondary"
              icon="logo-whatsapp"
              onPress={() => {
                if (newest) void Linking.openURL(whatsappReportUrl(reportText));
              }}
              testID="diagnostics-whatsapp"
            />
            <PrimaryButton
              label={t.sendEmail}
              variant="ghost"
              icon="mail-outline"
              onPress={() => {
                const url = mailReportUrl(reportText);
                if (url) void Linking.openURL(url);
              }}
              testID="diagnostics-email"
            />
            <AppText variant="caption" muted className="text-[11px]">
              {t.sendProblemHint}
            </AppText>
          </View>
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
