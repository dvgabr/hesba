import { createDefaultZakatProfile } from '@/features/zakat/calculations';
import {
  draftFromProfile,
  parseGramsInput,
  parsePriceInput,
  profileUpdateFromDraft,
  zakatSettingsSignature,
  NISAB_GOLD_GRAMS,
  NISAB_SILVER_GRAMS,
} from '@/features/zakat/settings';

/**
 * The settings screen is only a form: these tests hold the translation between
 * what the owner typed and the profile update the repository stores. Every
 * value asserted here comes from the stored profile or the field, never from a
 * default invented in the screen.
 */
describe('Zakat settings draft', () => {
  it('starts from the stored profile, including the fixed policy values', () => {
    const profile = createDefaultZakatProfile(1_700_000_000_000);
    const draft = draftFromProfile({
      ...profile,
      goldPricePerGramMinor: 512_345,
      silverPricePerGramMinor: 6_700,
      hawlStartDate: '2026-02-14',
    });

    expect(draft.goldPrice).toBe('5123.45');
    expect(draft.silverPrice).toBe('67.00');
    expect(draft.hawlStartDate).toBe('2026-02-14');
    expect(draft.schedulingMode).toBe('dynamic');
    expect(draft.nisabStandard).toBe('silver');
    expect(draft.nisabGoldGrams).toBe('85');
    expect(draft.nisabSilverGrams).toBe('595');
    expect(draft.liabilityDeduction).toBe('due_now');
    expect(draft.longTermInvestments).toBe('exclude');
    expect(draft.doubtfulReceivables).toBe('exclude');
    expect(draft.hawlContinuity).toBe('start_and_end');
    expect(draft.fixedHijriMonth).toBe(9);
    expect(draft.fixedHijriDay).toBe(1);
  });

  it('keeps an unset price empty instead of inventing one', () => {
    const draft = draftFromProfile(createDefaultZakatProfile());
    expect(draft.goldPrice).toBe('');
    expect(draft.silverPrice).toBe('');
    expect(draft.hawlStartDate).toBe('');
  });

  it('reads money and gram text the way the rest of the app does', () => {
    expect(parsePriceInput('')).toBe(0);
    expect(parsePriceInput('5123.45')).toBe(512_345);
    // Arabic-Indic digits and the Arabic decimal separator from an Arabic keyboard.
    expect(parsePriceInput('٥١٢٣٫٤٥')).toBe(512_345);
    expect(parsePriceInput('abc')).toBeNull();
    expect(parsePriceInput('1.234')).toBeNull();

    expect(parseGramsInput('85', NISAB_GOLD_GRAMS)).toBe(85);
    expect(parseGramsInput('595.5', NISAB_SILVER_GRAMS)).toBe(595.5);
    expect(parseGramsInput('', NISAB_GOLD_GRAMS)).toBeNull();
    expect(parseGramsInput('0', NISAB_GOLD_GRAMS)).toBeNull();
    expect(parseGramsInput('1001', NISAB_GOLD_GRAMS)).toBeNull();
  });
});

describe('Zakat settings update', () => {
  const draft = () => ({
    ...draftFromProfile(createDefaultZakatProfile()),
    goldPrice: '5123.45',
    silverPrice: '67.00',
  });

  it('writes the prices, the policy and the dynamic Hawl start in one update', () => {
    const result = profileUpdateFromDraft({ ...draft(), hawlStartDate: '2026-02-14' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.update).toMatchObject({
      schedulingMode: 'dynamic',
      hawlStartDate: '2026-02-14',
      goldPricePerGramMinor: 512_345,
      silverPricePerGramMinor: 6_700,
      pricesSource: 'manual',
      policy: {
        nisabStandard: 'silver',
        nisabGoldGrams: 85,
        nisabSilverGrams: 595,
        liabilityDeduction: 'due_now',
        longTermInvestments: 'exclude',
        doubtfulReceivables: 'exclude',
        hawlContinuity: 'start_and_end',
      },
    });
    // The rate is not a screen field: the repository keeps it at 2.5%.
    expect(result.update.policy).not.toHaveProperty('rateBasisPoints');
    expect(result.update).not.toHaveProperty('fixedHijriMonth');
    expect(result.update).not.toHaveProperty('manualDueDate');
  });

  it('clears the Hawl start with null when the field is emptied', () => {
    const result = profileUpdateFromDraft({ ...draft(), hawlStartDate: '  ' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.update.hawlStartDate).toBeNull();
  });

  it('writes the fixed Hijri date in fixed mode and leaves the other dates alone', () => {
    const result = profileUpdateFromDraft({
      ...draft(),
      schedulingMode: 'fixed',
      fixedHijriMonth: 12,
      fixedHijriDay: 10,
      hawlStartDate: '2026-02-14',
      manualDueDate: '2027-03-01',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.update).toMatchObject({
      schedulingMode: 'fixed',
      fixedHijriMonth: 12,
      fixedHijriDay: 10,
    });
    expect(result.update).not.toHaveProperty('hawlStartDate');
    expect(result.update).not.toHaveProperty('manualDueDate');
  });

  it('writes the manual due date in manual mode', () => {
    const result = profileUpdateFromDraft({
      ...draft(),
      schedulingMode: 'manual',
      manualDueDate: '2027-03-01',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.update).toMatchObject({
      schedulingMode: 'manual',
      manualDueDate: '2027-03-01',
    });
    expect(result.update).not.toHaveProperty('hawlStartDate');
  });

  it('carries a changed Nisab standard and grams through', () => {
    const result = profileUpdateFromDraft({
      ...draft(),
      nisabStandard: 'gold',
      nisabGoldGrams: '87.48',
      nisabSilverGrams: '612.36',
      liabilityDeduction: 'all',
      longTermInvestments: 'include',
      doubtfulReceivables: 'include',
      hawlContinuity: 'continuous',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.update.policy).toMatchObject({
      nisabStandard: 'gold',
      nisabGoldGrams: 87.48,
      nisabSilverGrams: 612.36,
      liabilityDeduction: 'all',
      longTermInvestments: 'include',
      doubtfulReceivables: 'include',
      hawlContinuity: 'continuous',
    });
  });

  it('reports which field is wrong instead of saving a partial profile', () => {
    expect(profileUpdateFromDraft({ ...draft(), goldPrice: 'x' })).toEqual({
      ok: false,
      problem: 'prices',
    });
    expect(profileUpdateFromDraft({ ...draft(), nisabGoldGrams: '' })).toEqual({
      ok: false,
      problem: 'nisab',
    });
    expect(profileUpdateFromDraft({ ...draft(), nisabSilverGrams: '20000' })).toEqual({
      ok: false,
      problem: 'nisab',
    });
    expect(
      profileUpdateFromDraft({ ...draft(), hawlStartDate: '2026-02-30' }),
    ).toEqual({ ok: false, problem: 'date' });
    expect(
      profileUpdateFromDraft({
        ...draft(),
        schedulingMode: 'manual',
        manualDueDate: '2026-13-01',
      }),
    ).toEqual({ ok: false, problem: 'date' });
  });

  it('changes the form key when a stored setting changes', () => {
    const profile = createDefaultZakatProfile();
    const first = zakatSettingsSignature(profile);
    expect(zakatSettingsSignature({ ...profile })).toBe(first);
    expect(
      zakatSettingsSignature({
        ...profile,
        policy: { ...profile.policy, nisabStandard: 'gold' },
      }),
    ).not.toBe(first);
    expect(zakatSettingsSignature({ ...profile, goldPricePerGramMinor: 1 })).not.toBe(first);
    expect(zakatSettingsSignature({ ...profile, schedulingMode: 'fixed' })).not.toBe(first);
  });
});
