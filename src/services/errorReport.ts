import Constants from 'expo-constants';
import { Platform, Share } from 'react-native';

import { SUPPORT_WHATSAPP, supportEmail, whatsappDigits } from '@/constants/support';
import type { ErrorEntry } from '@/services/errorLog';
import type { Language } from '@/types';

/**
 * The problem report the owner sends from the app.
 *
 * Nothing from the database is included, and the recorded error text is not
 * forwarded as it was captured: a message can carry whatever the failing code
 * put in it, including a name, an amount or a card number. The report keeps a
 * short allowlist of facts (kind, where, app version, device, time) and a
 * scrubbed message in which every number, address, quoted value and free word
 * becomes a placeholder. `buildErrorReport` is the only place that text is
 * built, so what the preview shows is what gets sent.
 */

export type ErrorKind = 'storage' | 'network' | 'screen' | 'input' | 'unknown';

const KIND_LABELS: Record<ErrorKind, { en: string; ar: string }> = {
  storage: { en: 'Storage', ar: 'التخزين' },
  network: { en: 'Network', ar: 'الشبكة' },
  screen: { en: 'Screen', ar: 'الشاشة' },
  input: { en: 'Input', ar: 'المدخلات' },
  unknown: { en: 'Unknown', ar: 'غير معروف' },
};

const COPY = {
  en: {
    heading: 'Hesba problem report',
    app: 'App',
    device: 'Device',
    time: 'When',
    kind: 'Kind',
    where: 'Where',
    error: 'Error',
    recent: 'Recent errors',
    noDetail: '(no readable detail)',
  },
  ar: {
    heading: 'تقرير مشكلة في حِسبة',
    app: 'النسخة',
    device: 'الجهاز',
    time: 'الوقت',
    kind: 'النوع',
    where: 'مكان الحدوث',
    error: 'الخطأ',
    recent: 'آخر أخطاء',
    noDetail: '(مفيش تفاصيل مقروءة)',
  },
} as const;

const KIND_PATTERNS: { kind: ErrorKind; test: RegExp }[] = [
  { kind: 'storage', test: /sqlite|database|\bdb\b|constraint|unique|no such table|transaction|asyncstorage/i },
  { kind: 'network', test: /network|fetch|timeout|offline|socket|connect|http|request|abort/i },
  { kind: 'screen', test: /render|component|jsx|react|element|hook|props/i },
  { kind: 'input', test: /invalid|required|validation|zod|expected|must be|parse/i },
];

/** The error class, from the recorded text. Only the label leaves the device. */
export function kindOf(message: string): ErrorKind {
  for (const { kind, test } of KIND_PATTERNS) {
    if (test.test(message)) return kind;
  }
  return 'unknown';
}

/**
 * Words that carry no household data: error vocabulary, types and schema names.
 * Anything else is free text and becomes a placeholder, so an unknown name can
 * never slip through as an ordinary word.
 */
const SAFE_WORDS = new Set([
  'a', 'aborted', 'abort', 'an', 'and', 'are', 'array', 'at', 'asyncstorage', 'boolean', 'but', 'by',
  'can', 'canceled', 'cancelled', 'cannot', 'close', 'column', 'component', 'components', 'connect',
  'connection', 'constraint', 'database', 'delete', 'denied', 'does', 'duplicate', 'empty', 'error',
  'errors', 'exceeded', 'exist', 'exists', 'expected', 'export', 'fail', 'failed', 'fetch', 'few',
  'file', 'filter', 'for', 'foreach', 'format', 'found', 'from', 'function', 'got', 'hook', 'hooks',
  'http', 'import', 'in', 'insert', 'invalid', 'is', 'json', 'jsx', 'length', 'load', 'many', 'map',
  'max', 'min', 'missing', 'module', 'must', 'nan', 'network', 'no', 'not', 'null', 'number', 'object',
  'of', 'offline', 'on', 'open', 'or', 'order', 'overflow', 'parse', 'path', 'permission', 'promise',
  'properties', 'property', 'props', 'provided', 'quota', 'range', 'rangeerror', 'react', 'read',
  'received', 'reduce', 'referenceerror', 'refused', 'render', 'request', 'required', 'response', 'row',
  'rows', 'save', 'select', 'socket', 'sqlite', 'stack', 'state', 'status', 'storage', 'string',
  'such', 'syntax', 'syntaxerror', 'table', 'the', 'timeout', 'to', 'too', 'transaction', 'type',
  'typeerror', 'undefined', 'unique', 'unknown', 'unsupported', 'update', 'value', 'values', 'was',
  'where', 'with', 'write',
]);

const PLACEHOLDER = /^<(text|number|email|url)>$/;
const LATIN_TOKEN = /^[A-Za-z_$][A-Za-z0-9_$.]*$/;

function isSafeToken(token: string): boolean {
  if (PLACEHOLDER.test(token)) return true;
  if (!LATIN_TOKEN.test(token)) return false;
  if (token.includes('_') || token.includes('.') || token.includes('$')) return true;
  if (token.length >= 2 && token === token.toUpperCase()) return true;
  return SAFE_WORDS.has(token.toLowerCase());
}

/**
 * A recorded error message, reduced to its technical skeleton.
 *
 * Emails, links, quoted values and numbers of two digits or more are replaced
 * first, then any Arabic text, then every remaining word that is not in the
 * safe vocabulary. Runs of the same placeholder collapse, so the shape of the
 * message survives without its contents.
 */
export function scrubText(raw: string, limit = 200): string {
  let text = (raw.split('\n')[0] ?? '').slice(0, 400);
  text = text.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '<email>');
  text = text.replace(/https?:\/\/\S+|www\.\S+/gi, '<url>');
  text = text.replace(/["'«»“”][^"'«»“”\n]{1,200}["'«»“”]/g, '<text>');
  text = text.replace(
    /[0-9\u0660-\u0669\u06F0-\u06F9](?:[0-9\u0660-\u0669\u06F0-\u06F9.,\s\u00A0-]{2,})[0-9\u0660-\u0669\u06F0-\u06F9]/g,
    '<number>',
  );
  text = text.replace(/[0-9\u0660-\u0669\u06F0-\u06F9]{2,}/g, '<number>');
  text = text.replace(/[\u0600-\u06FF]+(?:\s+[\u0600-\u06FF]+)*/g, '<text>');

  const kept: string[] = [];
  let seenInRun = new Set<string>();
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const core = word.replace(/[:;,!?]+$/, '');
    if (core.length === 0) continue;
    const value = isSafeToken(core) ? word : '<text>';
    if (!PLACEHOLDER.test(value)) {
      seenInRun = new Set<string>();
      kept.push(value);
      continue;
    }
    // A run of placeholders says nothing: each kind stands for the whole stretch.
    if (seenInRun.has(value)) continue;
    seenInRun.add(value);
    kept.push(value);
  }

  const message = kept.join(' ').trim();
  return message.length > limit ? `${message.slice(0, limit)}…` : message;
}

/**
 * Where the error happened, but only when it is a path or a component name.
 * A free-text context (a category name, a note) is dropped rather than cleaned.
 */
export function safeLocation(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (/^(?:src|app|modules|lib)\/[A-Za-z0-9_./-]{1,80}$/.test(trimmed)) return trimmed;
  const path = trimmed.match(/(?:src|app|modules|lib)\/[A-Za-z0-9_./-]{1,80}/);
  if (path) return path[0];
  const at = trimmed.match(/\bat\s+([A-Za-z_$][\w$]*(?:\.[\w$]+)*)/);
  const name = at?.[1];
  if (name && (/^[A-Z][A-Za-z0-9_$]{2,40}$/.test(name) || /^[A-Za-z_$][\w$]*(?:\.[\w$]+)+$/.test(name))) {
    return name;
  }
  return undefined;
}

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
  const name = Platform.OS === 'android' ? 'Android' : Platform.OS;
  const version = Platform.Version === undefined || Platform.Version === null ? '' : String(Platform.Version);
  const os = version.length > 0 ? `${name} ${version}` : name;
  return model ? `${os} · ${model}` : os;
}

function stamp(at: number): string {
  const date = new Date(at);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

/** The report text: readable, short, and free of anything the log recorded verbatim. */
export function buildErrorReport(
  entry: ErrorEntry,
  language: Language,
  recent: readonly ErrorEntry[] = [],
): string {
  const copy = COPY[language];
  const kind = kindOf(entry.message);
  const location = safeLocation(entry.context);
  const detail = scrubText(entry.message) || copy.noDetail;

  const lines = [
    copy.heading,
    `${copy.app}: ${appVersion()}`,
    `${copy.device}: ${deviceLabel()}`,
    `${copy.time}: ${stamp(entry.at)}`,
    `${copy.kind}: ${KIND_LABELS[kind][language]}`,
    `${copy.error}: ${detail}`,
  ];
  if (location) lines.splice(5, 0, `${copy.where}: ${location}`);

  const earlier = recent
    .filter((other) => other.id !== entry.id)
    .slice(0, 3)
    .map((other) => `- ${stamp(other.at)} · ${KIND_LABELS[kindOf(other.message)][language]} · ${scrubText(other.message, 100)}`);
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
