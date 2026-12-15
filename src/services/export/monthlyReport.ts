import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { AppError } from '@/services/errors';

/**
 * Turns the monthly report HTML into a PDF and opens the share sheet.
 *
 * The file is written to the app's own document directory, so nothing is
 * uploaded: the person chooses where it goes, exactly like the CSV export.
 */
export async function shareMonthlyReportPdf(html: string, fileName: string): Promise<string> {
  if (Platform.OS === 'web') {
    throw new AppError('export/unavailable', 'The PDF report is available in the mobile app.');
  }
  try {
    const { uri } = await Print.printToFileAsync({ html });
    const target = new File(Paths.cache, fileName);
    if (target.exists) target.delete();
    new File(uri).move(target);
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(target.uri, {
        dialogTitle: fileName,
        mimeType: 'application/pdf',
        UTI: 'com.adobe.pdf',
      });
    }
    return target.uri;
  } catch (cause) {
    if (cause instanceof AppError) throw cause;
    throw new AppError('export/failed', 'The PDF could not be created.');
  }
}
