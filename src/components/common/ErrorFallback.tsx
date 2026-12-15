import { Linking, View } from 'react-native';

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
 * report themselves: the system share sheet, or a WhatsApp chat with the support
 * number. Nothing leaves the device until they choose one.
 */
export function ErrorFallback({
  error,
  onRetry,
}: {
  error: Error;
  onRetry: () => void;
}) {
  const t = useStrings();
  const language = useLanguage();

  const report = (): ErrorEntry => ({
    id: `screen-${Date.now()}`,
    at: Date.now(),
    message: error.message || t.errorBody,
    context: error.stack?.split('\n')[1]?.trim(),
  });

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
      <View className="w-full gap-2">
        <PrimaryButton
          label={t.sendProblem}
          variant="secondary"
          icon="share-outline"
          onPress={() => void shareErrorReport(buildErrorReport(report(), language))}
          testID="error-fallback-share"
        />
        <PrimaryButton
          label={t.sendWhatsApp}
          variant="ghost"
          icon="logo-whatsapp"
          onPress={() => void Linking.openURL(whatsappReportUrl(buildErrorReport(report(), language)))}
          testID="error-fallback-whatsapp"
        />
        <PrimaryButton
          label={t.sendEmail}
          variant="ghost"
          icon="mail-outline"
          onPress={() => {
            const url = mailReportUrl(buildErrorReport(report(), language));
            if (url) void Linking.openURL(url);
          }}
          testID="error-fallback-email"
        />
      </View>
    </View>
  );
}
