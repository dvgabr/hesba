import { useMemo, useState } from 'react';

import { View } from 'react-native';
import { Alert } from '@/components/common/Alert';

import {
  AppText,
  BackToHomeButton,
  Card,
  ChoiceSheet,
  DatePicker,
  DetailRow,
  IconBadge,
  ListRow,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SectionHeader,
  SkeletonList,
  StatePanel,
  TextField,
  type SheetChoice,
} from '@/components/common';
import { HIJRI_MONTHS } from '@/constants/zakat';
import { schedulingModeLabel } from '@/features/zakat/format';
import { updateZakatProfile } from '@/features/zakat/repository';
import {
  draftFromProfile,
  profileUpdateFromDraft,
  zakatSettingsSignature,
  type ZakatSettingsDraft,
  type ZakatSettingsProblem,
} from '@/features/zakat/settings';
import { useZakatDashboard } from '@/features/zakat/useZakat';
import { useZakatStrings } from '@/features/zakat/useZakatStrings';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage } from '@/hooks/useStrings';
import { friendlyError } from '@/services/errors';
import { useSessionStore } from '@/store/session';
import { COLORS } from '@/theme';
import type { ZakatHawlPolicy, ZakatProfile } from '@/types';
import type { ZakatStrings } from '@/localization/zakat';
import { formatDate } from '@/utils/dates';

type OpenSheet =
  | 'mode'
  | 'month'
  | 'day'
  | 'standard'
  | 'deduction'
  | 'longTerm'
  | 'doubtful'
  | 'hawl'
  | null;

type IncludeExclude = ZakatSettingsDraft['longTermInvestments'];

const DAYS = Array.from({ length: 30 }, (_, index) => index + 1);

function problemMessage(problem: ZakatSettingsProblem, t: ZakatStrings): string {
  if (problem === 'prices') return t.pricesRequired;
  if (problem === 'nisab') return t.invalidNisab;
  return t.invalidDate;
}

function deductionLabel(value: ZakatSettingsDraft['liabilityDeduction'], t: ZakatStrings): string {
  if (value === 'none') return t.deductionNone;
  if (value === 'all') return t.deductionAll;
  return t.deductionDueNow;
}

function hawlLabel(value: ZakatHawlPolicy, t: ZakatStrings): string {
  return value === 'continuous' ? t.hawlContinuousOption : t.hawlStartEndOption;
}

function includeLabel(value: IncludeExclude, t: ZakatStrings): string {
  return value === 'include' ? t.includeOption : t.excludeOption;
}

/**
 * Every Zakat setting in one screen, reached from the Zakat dashboard and from
 * Settings. The fields are the ones the stored profile already holds: nothing
 * here changes how Zakat is calculated, and a confirmed cycle keeps its own
 * snapshot, so a change only affects later calculations.
 */
function ZakatSettingsForm({ profile }: { profile: ZakatProfile }) {
  const t = useZakatStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const uid = useSessionStore((state) => state.session.uid);

  const [draft, setDraft] = useState<ZakatSettingsDraft>(() => draftFromProfile(profile));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openSheet, setOpenSheet] = useState<OpenSheet>(null);

  const currency = profile.currency;
  const ratePercent = `${profile.policy.rateBasisPoints / 100}%`;
  const pricesUpdated = profile.pricesUpdatedAt
    ? formatDate(profile.pricesUpdatedAt, language)
    : t.pricesNotSet;

  const set = <K extends keyof ZakatSettingsDraft>(key: K, value: ZakatSettingsDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const modeChoices = useMemo<SheetChoice<ZakatSettingsDraft['schedulingMode']>[]>(
    () => [
      { value: 'dynamic', label: t.modeDynamic, description: t.modeDynamicHint },
      { value: 'fixed', label: t.modeFixed, description: t.modeFixedHint },
      { value: 'manual', label: t.modeManual, description: t.modeManualHint },
    ],
    [t],
  );

  const monthChoices = useMemo<SheetChoice<string>[]>(
    () =>
      HIJRI_MONTHS[language].map((name, index) => ({
        value: String(index + 1),
        label: name,
      })),
    [language],
  );

  const dayChoices = useMemo<SheetChoice<string>[]>(
    () => DAYS.map((day) => ({ value: String(day), label: String(day) })),
    [],
  );

  const standardChoices = useMemo<SheetChoice<ZakatSettingsDraft['nisabStandard']>[]>(
    () => [
      { value: 'silver', label: t.nisabSilverOption, description: t.nisabSilverOptionHint },
      { value: 'gold', label: t.nisabGoldOption, description: t.nisabGoldOptionHint },
    ],
    [t],
  );

  const deductionChoices = useMemo<SheetChoice<ZakatSettingsDraft['liabilityDeduction']>[]>(
    () => [
      { value: 'none', label: t.deductionNone, description: t.deductionNoneHint },
      { value: 'due_now', label: t.deductionDueNow, description: t.deductionDueNowHint },
      { value: 'all', label: t.deductionAll, description: t.deductionAllHint },
    ],
    [t],
  );

  const longTermChoices = useMemo<SheetChoice<IncludeExclude>[]>(
    () => [
      { value: 'exclude', label: t.excludeOption, description: t.longTermExcludeHint },
      { value: 'include', label: t.includeOption, description: t.longTermIncludeHint },
    ],
    [t],
  );

  const doubtfulChoices = useMemo<SheetChoice<IncludeExclude>[]>(
    () => [
      { value: 'exclude', label: t.excludeOption, description: t.doubtfulExcludeHint },
      { value: 'include', label: t.includeOption, description: t.doubtfulIncludeHint },
    ],
    [t],
  );

  const hawlChoices = useMemo<SheetChoice<ZakatHawlPolicy>[]>(
    () => [
      { value: 'start_and_end', label: t.hawlStartEndOption, description: t.hawlStartEndHint },
      { value: 'continuous', label: t.hawlContinuousOption, description: t.hawlContinuousHint },
    ],
    [t],
  );

  const save = async () => {
    setError(null);
    const result = profileUpdateFromDraft(draft);
    if (!result.ok) {
      setError(problemMessage(result.problem, t));
      return;
    }
    setSaving(true);
    try {
      await updateZakatProfile(uid, result.update);
      Alert.alert(t.settings, t.settingsSaved);
    } catch (cause) {
      setError(friendlyError(cause, t.somethingWrong));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      testID="zakat-settings-screen"
      footer={
        <PrimaryButton
          label={t.save}
          icon="checkmark"
          loading={saving}
          onPress={() => void save()}
          testID="save-zakat-settings-button"
        />
      }
    >
      <BackToHomeButton returnTo="/(tabs)/zakat" />
      <ScreenHeader title={t.settings} subtitle={t.settingsSubtitle} eyebrow={t.zakat} />

      <SectionHeader title={t.scheduleSection} icon="calendar-outline" />
      <Card className="mb-4" padded={false}>
        <ListRow
          icon="repeat-outline"
          tint={COLORS.indigo}
          title={t.schedulingMethod}
          value={schedulingModeLabel(draft.schedulingMode, t)}
          onPress={() => setOpenSheet('mode')}
          testID="zakat-scheduling-row"
        />
      </Card>

      {draft.schedulingMode === 'dynamic' ? (
        <Card className="mb-4">
          <DatePicker
            label={t.hawlStartDate}
            value={draft.hawlStartDate}
            onChange={(value) => set('hawlStartDate', value)}
            hint={t.hawlStartHint}
            containerClassName="mb-0"
            testID="zakat-settings-hawl-start"
          />
        </Card>
      ) : null}

      {draft.schedulingMode === 'fixed' ? (
        <Card className="mb-4" padded={false}>
          <ListRow
            icon="moon-outline"
            tint={COLORS.violet}
            title={t.hijriMonth}
            value={HIJRI_MONTHS[language][draft.fixedHijriMonth - 1] ?? String(draft.fixedHijriMonth)}
            onPress={() => setOpenSheet('month')}
            testID="zakat-settings-hijri-month"
          />
          <ListRow
            icon="calendar-outline"
            tint={COLORS.amber}
            title={t.hijriDay}
            value={String(draft.fixedHijriDay)}
            onPress={() => setOpenSheet('day')}
            divided
            testID="zakat-settings-hijri-day"
          />
        </Card>
      ) : null}

      {draft.schedulingMode === 'manual' ? (
        <Card className="mb-4">
          <DatePicker
            label={t.dueDate}
            value={draft.manualDueDate}
            onChange={(value) => set('manualDueDate', value)}
            hint={t.modeManualHint}
            containerClassName="mb-0"
            testID="zakat-settings-manual-due"
          />
        </Card>
      ) : null}

      <SectionHeader title={t.pricesSection} icon="cash-outline" />
      <Card className="mb-4">
        <TextField
          label={t.goldPrice}
          value={draft.goldPrice}
          onChangeText={(value) => set('goldPrice', value)}
          keyboardType="decimal-pad"
          direction="ltr"
          rightAccessory={<AppText variant="caption" muted>{currency}</AppText>}
          hint={t.goldPriceHint}
          testID="zakat-settings-gold-price"
        />
        <TextField
          label={t.silverPrice}
          value={draft.silverPrice}
          onChangeText={(value) => set('silverPrice', value)}
          keyboardType="decimal-pad"
          direction="ltr"
          rightAccessory={<AppText variant="caption" muted>{currency}</AppText>}
          hint={t.silverPriceHint}
          testID="zakat-settings-silver-price"
        />
        <DetailRow label={t.pricesUpdatedAt} value={pricesUpdated} />
      </Card>

      <SectionHeader title={t.nisabSection} icon="analytics-outline" />
      <Card className="mb-4" padded={false}>
        <ListRow
          icon="scale-outline"
          tint={COLORS.emerald}
          title={t.nisabStandardLabel}
          value={
            draft.nisabStandard === 'gold' ? t.nisabGoldOption : t.nisabSilverOption
          }
          onPress={() => setOpenSheet('standard')}
          testID="zakat-settings-standard-row"
        />
      </Card>
      <Card className="mb-4">
        <TextField
          label={t.nisabGoldGrams}
          value={draft.nisabGoldGrams}
          onChangeText={(value) => set('nisabGoldGrams', value)}
          keyboardType="decimal-pad"
          direction="ltr"
          rightAccessory={<AppText variant="caption" muted>{t.grams}</AppText>}
          testID="zakat-settings-gold-grams"
        />
        <TextField
          label={t.nisabSilverGrams}
          value={draft.nisabSilverGrams}
          onChangeText={(value) => set('nisabSilverGrams', value)}
          keyboardType="decimal-pad"
          direction="ltr"
          rightAccessory={<AppText variant="caption" muted>{t.grams}</AppText>}
          testID="zakat-settings-silver-grams"
        />
        <DetailRow label={t.zakatRate} value={ratePercent} />
        <AppText variant="caption" muted className="mt-2 text-[11px]">
          {t.fixedRateHint}
        </AppText>
      </Card>

      <SectionHeader title={t.methodologySection} icon="options-outline" />
      <Card className="mb-4" padded={false}>
        <ListRow
          icon="card-outline"
          tint={COLORS.orange}
          title={t.liabilityDeductionLabel}
          value={deductionLabel(draft.liabilityDeduction, t)}
          onPress={() => setOpenSheet('deduction')}
          testID="zakat-settings-deduction-row"
        />
        <ListRow
          icon="trending-up-outline"
          tint={COLORS.blue}
          title={t.longTermInvestmentsLabel}
          value={includeLabel(draft.longTermInvestments, t)}
          onPress={() => setOpenSheet('longTerm')}
          divided
          testID="zakat-settings-long-term-row"
        />
        <ListRow
          icon="hand-left-outline"
          tint={COLORS.teal}
          title={t.doubtfulReceivablesLabel}
          value={includeLabel(draft.doubtfulReceivables, t)}
          onPress={() => setOpenSheet('doubtful')}
          divided
          testID="zakat-settings-doubtful-row"
        />
        <ListRow
          icon="hourglass-outline"
          tint={COLORS.violet}
          title={t.hawlContinuityLabel}
          value={hawlLabel(draft.hawlContinuity, t)}
          onPress={() => setOpenSheet('hawl')}
          divided
          testID="zakat-settings-hawl-continuity-row"
        />
      </Card>

      {error ? (
        <StatePanel
          kind="error"
          title={t.somethingWrong}
          message={error}
          className="mb-4"
          testID="zakat-settings-error"
        />
      ) : null}

      <View
        className="mb-4 flex-row items-start gap-2 rounded-2xl border px-3 py-2.5"
        style={{ borderColor: palette.border, backgroundColor: palette.surfaceMuted }}
      >
        <IconBadge icon="information-circle-outline" color={palette.textMuted} size="sm" />
        <View className="min-w-0 flex-1 gap-1">
          <AppText variant="caption" muted className="text-[11px]">
            {t.policyNotice}
          </AppText>
          <AppText variant="caption" muted className="text-[11px]">
            {t.immutableNote}
          </AppText>
        </View>
      </View>

      <ChoiceSheet
        visible={openSheet === 'mode'}
        title={t.schedulingMethod}
        choices={modeChoices}
        value={draft.schedulingMode}
        onSelect={(value) => set('schedulingMode', value)}
        onClose={() => setOpenSheet(null)}
        testID="zakat-scheduling-sheet"
      />
      <ChoiceSheet
        visible={openSheet === 'month'}
        title={t.hijriMonth}
        choices={monthChoices}
        value={String(draft.fixedHijriMonth)}
        onSelect={(value) => set('fixedHijriMonth', Number(value))}
        onClose={() => setOpenSheet(null)}
        testID="zakat-hijri-month-sheet"
      />
      <ChoiceSheet
        visible={openSheet === 'day'}
        title={t.hijriDay}
        choices={dayChoices}
        value={String(draft.fixedHijriDay)}
        onSelect={(value) => set('fixedHijriDay', Number(value))}
        onClose={() => setOpenSheet(null)}
        testID="zakat-hijri-day-sheet"
      />
      <ChoiceSheet
        visible={openSheet === 'standard'}
        title={t.nisabStandardLabel}
        choices={standardChoices}
        value={draft.nisabStandard}
        onSelect={(value) => set('nisabStandard', value)}
        onClose={() => setOpenSheet(null)}
        testID="zakat-nisab-standard-sheet"
      />
      <ChoiceSheet
        visible={openSheet === 'deduction'}
        title={t.liabilityDeductionLabel}
        choices={deductionChoices}
        value={draft.liabilityDeduction}
        onSelect={(value) => set('liabilityDeduction', value)}
        onClose={() => setOpenSheet(null)}
        testID="zakat-deduction-sheet"
      />
      <ChoiceSheet
        visible={openSheet === 'longTerm'}
        title={t.longTermInvestmentsLabel}
        choices={longTermChoices}
        value={draft.longTermInvestments}
        onSelect={(value) => set('longTermInvestments', value)}
        onClose={() => setOpenSheet(null)}
        testID="zakat-long-term-sheet"
      />
      <ChoiceSheet
        visible={openSheet === 'doubtful'}
        title={t.doubtfulReceivablesLabel}
        choices={doubtfulChoices}
        value={draft.doubtfulReceivables}
        onSelect={(value) => set('doubtfulReceivables', value)}
        onClose={() => setOpenSheet(null)}
        testID="zakat-doubtful-sheet"
      />
      <ChoiceSheet
        visible={openSheet === 'hawl'}
        title={t.hawlContinuityLabel}
        choices={hawlChoices}
        value={draft.hawlContinuity}
        onSelect={(value) => set('hawlContinuity', value)}
        onClose={() => setOpenSheet(null)}
        testID="zakat-hawl-continuity-sheet"
      />
    </Screen>
  );
}

export default function ZakatSettingsScreen() {
  const { dashboard, loading } = useZakatDashboard();
  const t = useZakatStrings();

  if (loading) {
    return (
      <Screen testID="zakat-settings-screen">
        <BackToHomeButton returnTo="/(tabs)/zakat" />
        <ScreenHeader title={t.settings} subtitle={t.settingsSubtitle} eyebrow={t.zakat} />
        <SkeletonList count={4} />
      </Screen>
    );
  }

  return (
    <ZakatSettingsForm
      key={zakatSettingsSignature(dashboard.profile)}
      profile={dashboard.profile}
    />
  );
}
