import { useMemo, useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';

import { AppText } from './AppText';
import { PrimaryButton } from './PrimaryButton';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import {
  buildErrorReport,
  mailReportUrl,
  shareErrorReport,
  whatsappReportUrl,
} from '@/services/errorReport';
import type { ErrorEntry } from '@/services/errorLog';

/**
 * The screen shown instead of a blank one when a render throws.
 *
 * It names what happened, offers a retry, and gives the owner a way to send the
 * report themselves: the system share sheet, a WhatsApp chat with the support
 * number, or mail. The report text is built once, so the preview shows exactly
 * what the buttons send, and nothing leaves the device until they choose one.
 */
export function ErrorFallback({
  error,
  entry,
  onRetry,
}: {
  error: Error;
  entry: ErrorEntry | null;
  onRetry: () => void;
}) {
  const t = useStrings();
  const language = useLanguage();
  const [showPreview, setShowPreview] = useState(false);

  const reportText = useMemo(
    () => (entry ? buildErrorReport(entry, language) : ''),
    [entry, language],
  );

  return (
    <View className="flex-1 items-center justify-center gap-4 bg-surface px-6">
      <AppText variant="heading" className="text-center">
        {t.errorTitle}
      </AppText>
      <AppText variant="caption" muted className="text-center">
        {error.message || t.errorBody}
      </AppText>
      <AppText variant="caption" muted className="text-center">
        {t.errorSaved}
      </AppText>
      <PrimaryButton label={t.tryAgain} icon="refresh-outline" onPress={onRetry} />
      {reportText ? (
        <View className="w-full gap-2">
          <PrimaryButton
            label={showPreview ? t.previewHide : t.previewReport}
            variant="ghost"
            icon="eye-outline"
            onPress={() => setShowPreview((open) => !open)}
            testID="error-fallback-preview"
          />
          {showPreview ? (
            <View className="max-h-40 rounded-2xl border border-border bg-surface-muted p-3">
              <AppText variant="caption" muted className="mb-1">
                {t.previewHint}
              </AppText>
              <ScrollView>
                <AppText variant="caption" testID="error-fallback-report-text">
                  {reportText}
                </AppText>
              </ScrollView>
            </View>
          ) : null}
          <PrimaryButton
            label={t.sendProblem}
            variant="secondary"
            icon="share-outline"
            onPress={() => void shareErrorReport(reportText)}
            testID="error-fallback-share"
          />
          <PrimaryButton
            label={t.sendWhatsApp}
            variant="ghost"
            icon="logo-whatsapp"
            onPress={() => void Linking.openURL(whatsappReportUrl(reportText))}
            testID="error-fallback-whatsapp"
          />
          <PrimaryButton
            label={t.sendEmail}
            variant="ghost"
            icon="mail-outline"
            onPress={() => {
              const url = mailReportUrl(reportText);
              if (url) void Linking.openURL(url);
            }}
            testID="error-fallback-email"
          />
        </View>
      ) : null}
    </View>
  );
}
