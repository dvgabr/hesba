import { formatDate } from '@/utils/dates';
import { ZAKAT_RECIPIENT_META, hijriDateLabel } from '@/constants/zakat';
import type { ThemeColors } from '@/theme';
import type {
  Language,
  ZakatAssetType,
  ZakatCycleStatus,
  ZakatInclusionReason,
  ZakatLiabilityBreakdownLine,
  ZakatLiabilityType,
  ZakatPaymentMethod,
  ZakatRecipientCategory,
  ZakatSchedulingMode,
} from '@/types';
import type { ZakatStrings } from '@/localization/zakat';

/** Gregorian label for a stored `YYYY-MM-DD` day. */
export function formatZakatDate(iso: string | undefined, language: Language): string {
  if (!iso) return '—';
  const timestamp = new Date(`${iso}T12:00:00`).getTime();
  return Number.isFinite(timestamp) ? formatDate(timestamp, language) : iso;
}

export function formatZakatHijri(
  year: number | undefined,
  month: number | undefined,
  day: number | undefined,
  language: Language,
): string {
  if (year === undefined || month === undefined || day === undefined) return '—';
  return hijriDateLabel(year, month, day, language);
}

export function fill(template: string, values: Record<string, string | number>): string {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replace(`{${key}}`, String(value)),
    template,
  );
}

export function assetTypeLabel(type: ZakatAssetType, t: ZakatStrings): string {
  switch (type) {
    case 'cash':
      return t.assetTypeCash;
    case 'gold':
      return t.assetTypeGold;
    case 'silver':
      return t.assetTypeSilver;
    case 'investment':
      return t.assetTypeInvestment;
    case 'business_inventory':
      return t.assetTypeBusinessInventory;
    case 'receivable':
      return t.assetTypeReceivable;
    case 'personal':
      return t.assetTypePersonal;
  }
}

export function liabilityTypeLabel(type: ZakatLiabilityType, t: ZakatStrings): string {
  switch (type) {
    case 'debt':
      return t.liabilityDebt;
    case 'loan':
      return t.liabilityLoan;
    case 'installment':
      return t.liabilityInstallment;
    case 'other':
      return t.liabilityOther;
  }
}

export function paymentMethodLabel(method: ZakatPaymentMethod, t: ZakatStrings): string {
  switch (method) {
    case 'cash':
      return t.methodCash;
    case 'bank_transfer':
      return t.methodBank;
    case 'mobile_wallet':
      return t.methodWallet;
    case 'other':
      return t.methodOther;
  }
}

export function schedulingModeLabel(mode: ZakatSchedulingMode, t: ZakatStrings): string {
  if (mode === 'fixed') return t.modeFixed;
  if (mode === 'dynamic') return t.modeDynamic;
  return t.modeManual;
}

export function cycleStatusLabel(status: ZakatCycleStatus, t: ZakatStrings): string {
  switch (status) {
    case 'upcoming':
      return t.cycleStatusUpcoming;
    case 'tracking_hawl':
      return t.cycleStatusTracking;
    case 'due':
      return t.cycleStatusDue;
    case 'partially_paid':
      return t.cycleStatusPartiallyPaid;
    case 'fully_paid':
      return t.cycleStatusFullyPaid;
    case 'below_nisab':
      return t.cycleStatusBelowNisab;
    case 'archived':
      return t.cycleStatusArchived;
    default:
      return t.cycleStatusUnknown;
  }
}

export function cycleStatusTint(status: ZakatCycleStatus, palette: ThemeColors): string {
  switch (status) {
    case 'fully_paid':
      return palette.success;
    case 'partially_paid':
      return palette.warning;
    case 'due':
      return palette.danger;
    case 'below_nisab':
      return palette.textMuted;
    case 'archived':
      return palette.textMuted;
    case 'tracking_hawl':
    case 'upcoming':
    default:
      return palette.primary;
  }
}

export function recipientLabel(category: ZakatRecipientCategory, language: Language): string {
  return ZAKAT_RECIPIENT_META[category][language].name;
}

export function recipientDescription(
  category: ZakatRecipientCategory,
  language: Language,
): string {
  return ZAKAT_RECIPIENT_META[category][language].description;
}

export function inclusionReasonLabel(reason: ZakatInclusionReason, t: ZakatStrings): string {
  switch (reason) {
    case 'included':
      return t.reasonIncluded;
    case 'not_zakatable':
      return t.reasonNotZakatable;
    case 'personal_use':
      return t.reasonPersonalUse;
    case 'long_term_investment':
      return t.reasonLongTerm;
    case 'doubtful_receivable':
      return t.reasonDoubtful;
    case 'bad_debt':
      return t.reasonBadDebt;
    case 'invalid_value':
      return t.reasonInvalidValue;
    case 'missing_price':
      return t.reasonMissingPrice;
  }
}

export function liabilityReasonLabel(
  reason: ZakatLiabilityBreakdownLine['reason'],
  t: ZakatStrings,
): string {
  if (reason === 'deducted') return t.liabilityReasonDeducted;
  if (reason === 'clamped') return t.liabilityReasonClamped;
  return t.liabilityReasonNotDeducted;
}

export function scheduleRelativeLabel(
  daysRemaining: number | undefined,
  t: ZakatStrings,
): string | null {
  if (daysRemaining === undefined) return null;
  if (daysRemaining === 0) return t.dueToday;
  if (daysRemaining < 0) return fill(t.overdueBy, { days: Math.abs(daysRemaining) });
  return fill(t.nextDueIn, { days: daysRemaining });
}
