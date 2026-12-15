import Constants from 'expo-constants';
import { Platform, Share } from 'react-native';

import { SUPPORT_WHATSAPP, supportEmail, whatsappDigits } from '@/constants/support';
import type { ErrorEntry } from '@/services/errorLog';
import type { Language } from '@/types';

/**
 * The problem report the owner sends from the app.
 *
 * It carries what a developer needs and nothing that belongs to the household:
 * the app version, the device and Android version, when it happened, the error
 * message and where it was caught. No record, amount, name or database row is
 * ever included, because the text is built from the log entry alone.
 */

const COPY = {
  en: {
    heading: 'Hesba problem report',
    app: 'App',
    device: 'Device',
    time: 'When',
    error: 'Error',
    where: 'Where',
    recent: 'Recent errors',
  },
  ar: {
    heading: 'تقرير مشكلة في حِسبة',
    app: 'النسخة',
    device: 'الجهاز',
    time: 'الوقت',
    error: 'الخطأ',
    where: 'مكان الحدوث',
    recent: 'آخر أخطاء',
  },
} as const;

function appVersion(): string {
  const version = Constants.expoConfig?.version ?? '1.0.0';
  const build =
    Platform.OS === 'android'
      ? Constants.expoConfig?.android?.versionCode
      : Constants.expoConfig?.ios?.buildNumber;
  return build === undefined ? version : `${version} (${build})`;
}

function deviceLabel(): string {
  const constants = Platform.constants as { Model?: string; Brand?: string };
  const model = [constants?.Brand, constants?.Model].filter(Boolean).join(' ');
  const os = `${Platform.OS === 'android' ? 'Android' : Platform.OS} ${String(Platform.Version)}`;
  return model ? `${os} · ${model}` : os;
}

function stamp(at: number): string {
  const date = new Date(at);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

/** The report text: readable, short, and free of any household data. */
export function buildErrorReport(
  entry: ErrorEntry,
  language: Language,
  recent: readonly ErrorEntry[] = [],
): string {
  const copy = COPY[language];
  const lines = [
    copy.heading,
    `${copy.app}: ${appVersion()}`,
    `${copy.device}: ${deviceLabel()}`,
    `${copy.time}: ${stamp(entry.at)}`,
    `${copy.error}: ${entry.message}`,
  ];
  if (entry.context) lines.push(`${copy.where}: ${entry.context.slice(0, 300)}`);

  const earlier = recent
    .filter((other) => other.id !== entry.id)
    .slice(0, 3)
    .map((other) => `- ${stamp(other.at)} · ${other.message.slice(0, 120)}`);
  if (earlier.length > 0) {
    lines.push('', `${copy.recent}:`, ...earlier);
  }
  return lines.join('\n').slice(0, 1200);
}

/** The system share sheet: the owner picks WhatsApp, mail or anything else. */
export async function shareErrorReport(text: string): Promise<void> {
  await Share.share({ message: text });
}

/** A direct WhatsApp chat with the support number, prefilled with the report. */
export function whatsappReportUrl(text: string): string {
  return `https://wa.me/${whatsappDigits(SUPPORT_WHATSAPP)}?text=${encodeURIComponent(text)}`;
}

export function mailReportUrl(text: string): string | undefined {
  const email = supportEmail();
  if (!email) return undefined;
  const subject = encodeURIComponent(COPY.en.heading);
  return `mailto:${email}?subject=${subject}&body=${encodeURIComponent(text)}`;
}
