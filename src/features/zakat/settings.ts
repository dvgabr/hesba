/**
 * The Zakat settings screen's draft, and the profile update it produces.
 *
 * Pure on purpose: the screen holds only the text the owner typed and the
 * choices they picked, and this module turns that into the same
 * `updateZakatProfile` call the prices-and-Hawl card used to make. No default
 * lives here: every value comes from the stored profile or from the field, so
 * the screen can never invent a ruling of its own.
 */

import type {
  ZakatHawlPolicy,
  ZakatLiabilityDeduction,
  ZakatNisabStandard,
  ZakatProfile,
  ZakatSchedulingMode,
} from '@/types';
import { MONEY_TEXT, normalizeNumericInput } from '@/utils/input';
import { fromMinor, toMinor } from '@/utils/money';
import { isValidDateString } from './calculations';
import type { ZakatProfileUpdate } from './repository';

/** Every stored setting the screen edits, as the field text it starts from. */
export interface ZakatSettingsDraft {
  schedulingMode: ZakatSchedulingMode;
  hawlStartDate: string;
  fixedHijriMonth: number;
  fixedHijriDay: number;
  manualDueDate: string;
  goldPrice: string;
  silverPrice: string;
  nisabStandard: ZakatNisabStandard;
  nisabGoldGrams: string;
  nisabSilverGrams: string;
  liabilityDeduction: ZakatLiabilityDeduction;
  longTermInvestments: 'include' | 'exclude';
  doubtfulReceivables: 'include' | 'exclude';
  hawlContinuity: ZakatHawlPolicy;
}

export type ZakatSettingsProblem = 'prices' | 'nisab' | 'date';

export type ZakatSettingsResult =
  | { ok: true; update: ZakatProfileUpdate }
  | { ok: false; problem: ZakatSettingsProblem };

/** Grams the engine accepts, matching the clamp in `normalizePolicy`. */
export const NISAB_GOLD_GRAMS = { min: 1, max: 1000 } as const;
export const NISAB_SILVER_GRAMS = { min: 1, max: 10_000 } as const;

function priceText(minor: number): string {
  return minor > 0 ? fromMinor(minor).toFixed(2) : '';
}

/** `''` means "no price yet" (0), anything unparseable is `null`. */
export function parsePriceInput(value: string): number | null {
  const text = normalizeNumericInput(value.trim());
  if (text === '') return 0;
  if (!MONEY_TEXT.test(text)) return null;
  try {
    return toMinor(text);
  } catch {
    return null;
  }
}

export function parseGramsInput(
  value: string,
  range: { min: number; max: number },
): number | null {
  const text = normalizeNumericInput(value.trim());
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return null;
  const grams = Number(text);
  if (!Number.isFinite(grams) || grams < range.min || grams > range.max) return null;
  return grams;
}

export function draftFromProfile(profile: ZakatProfile): ZakatSettingsDraft {
  return {
    schedulingMode: profile.schedulingMode,
    hawlStartDate: profile.hawlStartDate ?? '',
    fixedHijriMonth: profile.fixedHijriMonth ?? 9,
    fixedHijriDay: profile.fixedHijriDay ?? 1,
    manualDueDate: profile.manualDueDate ?? '',
    goldPrice: priceText(profile.goldPricePerGramMinor),
    silverPrice: priceText(profile.silverPricePerGramMinor),
    nisabStandard: profile.policy.nisabStandard,
    nisabGoldGrams: String(profile.policy.nisabGoldGrams),
    nisabSilverGrams: String(profile.policy.nisabSilverGrams),
    liabilityDeduction: profile.policy.liabilityDeduction,
    longTermInvestments: profile.policy.longTermInvestments,
    doubtfulReceivables: profile.policy.doubtfulReceivables,
    hawlContinuity: profile.policy.hawlContinuity,
  };
}

/**
 * The update to store. Only the dates that belong to the chosen mode are
 * written, so switching modes never clears a date the owner may come back to.
 */
export function profileUpdateFromDraft(draft: ZakatSettingsDraft): ZakatSettingsResult {
  const goldPrice = parsePriceInput(draft.goldPrice);
  const silverPrice = parsePriceInput(draft.silverPrice);
  if (goldPrice === null || silverPrice === null) return { ok: false, problem: 'prices' };

  const goldGrams = parseGramsInput(draft.nisabGoldGrams, NISAB_GOLD_GRAMS);
  const silverGrams = parseGramsInput(draft.nisabSilverGrams, NISAB_SILVER_GRAMS);
  if (goldGrams === null || silverGrams === null) return { ok: false, problem: 'nisab' };

  const hawlStart = draft.hawlStartDate.trim();
  const manualDue = draft.manualDueDate.trim();
  if (hawlStart && !isValidDateString(hawlStart)) return { ok: false, problem: 'date' };
  if (manualDue && !isValidDateString(manualDue)) return { ok: false, problem: 'date' };

  const update: ZakatProfileUpdate = {
    schedulingMode: draft.schedulingMode,
    // Storage stays on the Gregorian ISO day; the label is Hijri. Nothing else
    // in the app switches this, so the screen keeps the stored default.
    calendar: 'hijri',
    goldPricePerGramMinor: goldPrice,
    silverPricePerGramMinor: silverPrice,
    pricesSource: 'manual',
    policy: {
      nisabStandard: draft.nisabStandard,
      nisabGoldGrams: goldGrams,
      nisabSilverGrams: silverGrams,
      liabilityDeduction: draft.liabilityDeduction,
      longTermInvestments: draft.longTermInvestments,
      doubtfulReceivables: draft.doubtfulReceivables,
      hawlContinuity: draft.hawlContinuity,
    },
  };

  if (draft.schedulingMode === 'dynamic') update.hawlStartDate = hawlStart || null;
  if (draft.schedulingMode === 'fixed') {
    update.fixedHijriMonth = draft.fixedHijriMonth;
    update.fixedHijriDay = draft.fixedHijriDay;
  }
  if (draft.schedulingMode === 'manual') update.manualDueDate = manualDue || null;

  return { ok: true, update };
}

/**
 * A key for the form's draft state. The screen is remounted when the stored
 * profile changes, so a save can never be overwritten by a stale copy and no
 * effect has to sync form state.
 */
export function zakatSettingsSignature(profile: ZakatProfile): string {
  const policy = profile.policy;
  return [
    profile.schedulingMode,
    profile.hawlStartDate ?? '',
    profile.fixedHijriMonth ?? '',
    profile.fixedHijriDay ?? '',
    profile.manualDueDate ?? '',
    profile.goldPricePerGramMinor,
    profile.silverPricePerGramMinor,
    policy.nisabStandard,
    policy.nisabGoldGrams,
    policy.nisabSilverGrams,
    policy.liabilityDeduction,
    policy.longTermInvestments,
    policy.doubtfulReceivables,
    policy.hawlContinuity,
  ].join('|');
}
