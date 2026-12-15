import { useEffect, useMemo, useRef, useState } from 'react';

import { router } from 'expo-router';
import { View } from 'react-native';
import { Alert } from '@/components/common/Alert';

import {
  AppText,
  Card,
  DatePicker,
  DetailRow,
  IconBadge,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SectionHeader,
  SkeletonList,
  StatePanel,
  TextField,
} from '@/components/common';
import { isValidDateString } from '@/features/zakat/calculations';
import {
  ZakatAssetRow,
  ZakatLiabilityRow,
  ZakatQuickAction,
  ZakatSavingsCard,
  ZakatStatusChip,
  ZakatWarningPanel,
} from '@/features/zakat/components';
import { formatZakatDate, scheduleRelativeLabel } from '@/features/zakat/format';
import {
  confirmZakatCycle,
  deleteZakatAsset,
  deleteZakatLiability,
  syncZakatAssetsFromSavings,
  updateZakatProfile,
} from '@/features/zakat/repository';
import {
  liveGoldPriceMinor,
  savingsDrift,
  savingsGoldPriceMinor,
} from '@/features/zakat/savings';
import { useZakatDashboard } from '@/features/zakat/useZakat';
import { useZakatStrings } from '@/features/zakat/useZakatStrings';
import { useSavings } from '@/features/savings/useSavings';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useIsagha } from '@/hooks/useIsagha';
import { useRates } from '@/hooks/useRates';
import { useLanguage } from '@/hooks/useStrings';
import { friendlyError } from '@/services/errors';
import { useSessionStore } from '@/store/session';
import { COLORS } from '@/theme';
import type { ZakatAsset, ZakatLiability } from '@/types';
import { MONEY_TEXT, normalizeNumericInput } from '@/utils/input';
import { formatMoney, fromMinor, toMinor } from '@/utils/money';
import { savingsValuation } from '@/utils/savings';

function priceText(minor: number): string {
  return minor > 0 ? fromMinor(minor).toFixed(2) : '';
}

function parsePrice(value: string): number | null {
  const text = normalizeNumericInput(value.trim());
  if (text === '') return 0;
  if (!MONEY_TEXT.test(text)) return null;
  try {
    return toMinor(text);
  } catch {
    return null;
  }
}

interface SetupValues {
  goldMinor: number;
  silverMinor: number;
  hawlStart: string;
}

/**
 * Prices and Hawl start live in one small card. It owns its draft state and is
 * remounted with a key when the stored profile changes, so there is no effect
 * syncing form state and no chance of overwriting a newer value with a stale one.
 */
function ZakatSetupCard({
  gold,
  silver,
  hawlStart,
  currency,
  onSave,
}: {
  gold: string;
  silver: string;
  hawlStart: string;
  currency: string;
  onSave: (values: SetupValues) => Promise<void>;
}) {
  const t = useZakatStrings();
  const [goldPrice, setGoldPrice] = useState(gold);
  const [silverPrice, setSilverPrice] = useState(silver);
  const [start, setStart] = useState(hawlStart);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    const goldMinor = parsePrice(goldPrice);
    const silverMinor = parsePrice(silverPrice);
    const value = start.trim();

    if (goldMinor === null || silverMinor === null) {
      setError(t.pricesRequired);
      return;
    }
    if (value && !isValidDateString(value)) {
      setError(t.invalidDate);
      return;
    }

    setSaving(true);
    try {
      await onSave({ goldMinor, silverMinor, hawlStart: value });
    } catch (cause) {
      setError(friendlyError(cause, t.somethingWrong));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="mb-4">
      <AppText variant="caption" muted className="mb-3">
        {t.setupHint}
      </AppText>
      <TextField
        label={t.goldPrice}
        value={goldPrice}
        onChangeText={setGoldPrice}
        keyboardType="decimal-pad"
        direction="ltr"
        rightAccessory={currency}
        hint={t.goldPriceHint}
        testID="zakat-gold-price-input"
      />
      <TextField
        label={t.silverPrice}
        value={silverPrice}
        onChangeText={setSilverPrice}
        keyboardType="decimal-pad"
        direction="ltr"
        rightAccessory={currency}
        hint={t.silverPriceHint}
        testID="zakat-silver-price-input"
      />
      <DatePicker
        label={t.hawlStartDate}
        value={start}
        onChange={setStart}
        hint={t.hawlStartHint}
        testID="zakat-hawl-start"
      />
      {error ? (
        <StatePanel kind="error" title={t.somethingWrong} message={error} className="mt-3" />
      ) : null}
      <View className="mt-2">
        <PrimaryButton
          label={t.save}
          icon="checkmark"
          variant="secondary"
          loading={saving}
          onPress={() => void save()}
          testID="save-zakat-setup-button"
        />
      </View>
    </Card>
  );
}

export default function ZakatDashboardScreen() {
  const t = useZakatStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const uid = useSessionStore((state) => state.session.uid);
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const { dashboard, state, loading } = useZakatDashboard();
  const currency = dashboard.profile.currency;
  const { assets: savings, loading: savingsLoading } = useSavings(householdId);
  const { rates } = useRates();
  const { prices: market } = useIsagha();

  const [confirming, setConfirming] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const autoSynced = useRef(false);

  // The Savings screen values gold at today's price and converts other
  // currencies; the same numbers have to land in Zakat.
  const savingsValues = useMemo(() => {
    const valuation = savingsValuation(savings, currency, rates, market);
    const values: Record<string, number> = {};
    const goldEntries: { karat?: number; marketPriceMinor?: number }[] = [];
    for (const entry of valuation.assets) {
      values[entry.asset.id] = entry.currentBaseMinor;
      if (entry.asset.kind === 'gold') {
        goldEntries.push({
          karat: entry.asset.karat,
          marketPriceMinor: entry.marketPriceMinor,
        });
      }
    }
    return { values, goldEntries };
  }, [savings, currency, rates, market]);

  const drift = useMemo(
    () => savingsDrift(state.assets, savings, state.profile.ignoredSavingsIds),
    [state.assets, savings, state.profile.ignoredSavingsIds],
  );

  const runSync = async () => {
    setSyncing(true);
    try {
      const result = await syncZakatAssetsFromSavings(uid, savings, {
        values: savingsValues.values,
        goldPricePerGramMinor:
          liveGoldPriceMinor(savingsValues.goldEntries) ?? savingsGoldPriceMinor(savings),
      });
      if (result.added + result.updated + result.removed === 0) {
        Alert.alert(t.syncTitle, t.syncNothing);
      } else {
        Alert.alert(t.syncTitle, t.syncDone);
      }
    } catch (cause) {
      Alert.alert(t.somethingWrong, friendlyError(cause, t.somethingWrong));
    } finally {
      setSyncing(false);
    }
  };

  // The first visit copies whatever Savings already holds, so the dashboard is
  // never empty while the household has savings. Later changes stay put until
  // the user syncs, because a sync overwrites Zakat-side values.
  useEffect(() => {
    if (autoSynced.current || loading || savingsLoading) return;
    if (state.assets.length > 0 || savings.length === 0) {
      autoSynced.current = true;
      return;
    }
    autoSynced.current = true;
    void syncZakatAssetsFromSavings(uid, savings, {
      values: savingsValues.values,
      goldPricePerGramMinor:
        liveGoldPriceMinor(savingsValues.goldEntries) ?? savingsGoldPriceMinor(savings),
    }).catch(() => {
      // A failed import is retried by the sync button; the screen stays usable.
    });
  }, [loading, savingsLoading, savings, savingsValues, state.assets.length, uid]);

  const askSync = () => {
    if (drift.total === 0) {
      Alert.alert(t.syncTitle, t.syncNothing);
      return;
    }
    Alert.alert(t.syncConfirmTitle, t.syncConfirmBody, [
      { text: t.cancel, style: 'cancel' },
      { text: t.syncNow, onPress: () => void runSync() },
    ]);
  };

  const assetLines = useMemo(
    () => new Map(dashboard.breakdown.assets.map((line) => [line.assetId, line])),
    [dashboard.breakdown.assets],
  );
  const liabilityLines = useMemo(
    () => new Map(dashboard.breakdown.liabilities.map((line) => [line.liabilityId, line])),
    [dashboard.breakdown.liabilities],
  );

  const current = dashboard.currentCycle;
  const dueDate = dashboard.schedule.dueDate;
  const alreadyConfirmed = Boolean(
    current && !current.archivedAt && current.dueDate === dueDate && !current.correctionOf,
  );
  const canConfirm = dashboard.breakdown.canCalculate && Boolean(dueDate) && !alreadyConfirmed;

  const saveSetup = async (values: SetupValues) => {
    await updateZakatProfile(uid, {
      schedulingMode: 'dynamic',
      calendar: 'hijri',
      hawlStartDate: values.hawlStart || null,
      goldPricePerGramMinor: values.goldMinor,
      silverPricePerGramMinor: values.silverMinor,
      pricesSource: 'manual',
    });
    Alert.alert(t.setup, t.settingsSaved);
  };

  const confirm = () => {
    Alert.alert(t.confirmCycle, t.confirmCycleHint, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.confirmCycle,
        onPress: async () => {
          setConfirming(true);
          try {
            await confirmZakatCycle(uid);
            router.push('/(tabs)/zakat/history');
          } catch (cause) {
            Alert.alert(t.somethingWrong, friendlyError(cause, t.somethingWrong));
          } finally {
            setConfirming(false);
          }
        },
      },
    ]);
  };

  const removeAsset = (asset: ZakatAsset) => {
    const message = asset.savingsId
      ? `${t.confirmDeleteAsset}\n\n${t.removeLinkedHint}`
      : t.confirmDeleteAsset;
    Alert.alert(t.delete, message, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.delete,
        style: 'destructive',
        onPress: () => {
          void deleteZakatAsset(uid, asset.id).catch((cause) =>
            Alert.alert(t.somethingWrong, friendlyError(cause, t.somethingWrong)),
          );
        },
      },
    ]);
  };

  const removeLiability = (liability: ZakatLiability) => {
    Alert.alert(t.delete, t.confirmDeleteLiability, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.delete,
        style: 'destructive',
        onPress: () => {
          void deleteZakatLiability(uid, liability.id).catch((cause) =>
            Alert.alert(t.somethingWrong, friendlyError(cause, t.somethingWrong)),
          );
        },
      },
    ]);
  };

  const dueToday =
    current && !current.archivedAt
      ? current.remainingMinor > 0
        ? { label: t.recordPayment, icon: 'cash-outline' as const, action: 'pay' as const }
        : { label: t.viewHistory, icon: 'time-outline' as const, action: 'history' as const }
      : { label: t.confirmCycle, icon: 'checkmark-circle-outline' as const, action: 'confirm' as const };

  const onFooterPress = () => {
    if (dueToday.action === 'pay' && current) {
      router.push({
        pathname: '/(tabs)/zakat/history',
        params: { pay: current.id },
      });
      return;
    }
    if (dueToday.action === 'history') {
      router.push('/(tabs)/zakat/history');
      return;
    }
    confirm();
  };

  return (
    <Screen
      testID="zakat-dashboard-screen"
      footer={
        <PrimaryButton
          label={dueToday.label}
          icon={dueToday.icon}
          loading={confirming}
          disabled={dueToday.action === 'confirm' && !canConfirm}
          onPress={onFooterPress}
          testID="zakat-primary-action"
        />
      }
    >
      <ScreenHeader
        title={t.zakat}
        subtitle={t.zakatSubtitle}
        eyebrow={t.dashboardEyebrow}
        showMenu
      />

      {loading ? (
        <SkeletonList count={5} />
      ) : (
        <>
          <ZakatWarningPanel
            warnings={dashboard.warnings}
            onAddAsset={() => router.push('/(tabs)/zakat/entry-form?kind=asset')}
          />

          <Card className="mb-4">
            <View className="mb-3 flex-row items-center justify-between gap-3">
              <AppText variant="heading" className="text-[16px]">
                {t.wealthSummary}
              </AppText>
              {current ? <ZakatStatusChip status={current.status} /> : null}
            </View>
            <View className="gap-2">
              <DetailRow
                label={t.totalZakatableWealth}
                value={formatMoney(dashboard.breakdown.netZakatableWealthMinor, currency)}
              />
              <DetailRow
                label={t.currentNisab}
                value={
                  dashboard.breakdown.canCalculate
                    ? formatMoney(dashboard.breakdown.nisabValueMinor, currency)
                    : t.pricesRequired
                }
              />
              <DetailRow
                label={t.zakatDue}
                value={formatMoney(
                  current ? current.totalZakatDueMinor : dashboard.breakdown.totalZakatDueMinor,
                  currency,
                )}
              />
              {current ? (
                <DetailRow label={t.alreadyPaid} value={formatMoney(current.totalPaidMinor, currency)} />
              ) : null}
              <DetailRow
                label={t.remaining}
                value={formatMoney(
                  current ? current.remainingMinor : dashboard.breakdown.totalZakatDueMinor,
                  currency,
                )}
                emphasized
              />
            </View>
            <AppText variant="caption" muted className="mt-3 text-[11px]">
              {dueDate
                ? `${t.nextDue}: ${formatZakatDate(dueDate, language)} · ${scheduleRelativeLabel(
                    dashboard.schedule.daysRemaining,
                    t,
                  )}`
                : t.noScheduleHint}
            </AppText>
          </Card>

          <View className="mb-5 flex-row gap-2">
            <ZakatQuickAction
              label={t.addAsset}
              icon="add-circle-outline"
              tint={COLORS.emerald}
              onPress={() => router.push('/(tabs)/zakat/entry-form?kind=asset')}
              testID="zakat-quick-add-asset"
            />
            <ZakatQuickAction
              label={t.addLiability}
              icon="remove-circle-outline"
              tint={COLORS.orange}
              onPress={() => router.push('/(tabs)/zakat/entry-form?kind=liability')}
              testID="zakat-quick-add-liability"
            />
            <ZakatQuickAction
              label={t.viewHistory}
              icon="time-outline"
              tint={COLORS.indigo}
              onPress={() => router.push('/(tabs)/zakat/history')}
              testID="zakat-quick-history"
            />
          </View>

          <SectionHeader
            title={t.assets}
            icon="wallet-outline"
            actionLabel={t.add}
            onAction={() => router.push('/(tabs)/zakat/entry-form?kind=asset')}
          />
          <ZakatSavingsCard
            pending={drift.total}
            savingsCount={savings.length}
            busy={syncing}
            onSync={askSync}
            onOpenSavings={() => router.push('/(tabs)/savings')}
          />
          {dashboard.assets.length > 0 ? (
            dashboard.assets.map((asset) => {
              const line = assetLines.get(asset.id);
              return (
                <ZakatAssetRow
                  key={asset.id}
                  asset={asset}
                  valueMinor={line?.valueMinor ?? asset.valueMinor}
                  included={line?.included ?? false}
                  reason={line?.reason ?? 'invalid_value'}
                  currency={currency}
                  onPress={() =>
                    router.push({
                      pathname: '/(tabs)/zakat/entry-form',
                      params: { id: asset.id, kind: 'asset' },
                    })
                  }
                  onDelete={() => removeAsset(asset)}
                />
              );
            })
          ) : (
            <StatePanel
              kind="empty"
              icon="wallet-outline"
              title={t.noAssets}
              message={t.noAssetsHint}
              actionLabel={t.addAsset}
              onAction={() => router.push('/(tabs)/zakat/entry-form?kind=asset')}
              className="mb-4"
            />
          )}

          <View className="mt-5">
            <SectionHeader
              title={t.liabilities}
              icon="card-outline"
              actionLabel={t.add}
              onAction={() => router.push('/(tabs)/zakat/entry-form?kind=liability')}
            />
            {dashboard.liabilities.length > 0 ? (
              dashboard.liabilities.map((liability) => (
                <ZakatLiabilityRow
                  key={liability.id}
                  liability={liability}
                  line={liabilityLines.get(liability.id)}
                  currency={currency}
                  onPress={() =>
                    router.push({
                      pathname: '/(tabs)/zakat/entry-form',
                      params: { id: liability.id, kind: 'liability' },
                    })
                  }
                  onDelete={() => removeLiability(liability)}
                />
              ))
            ) : (
              <StatePanel
                kind="empty"
                icon="card-outline"
                title={t.noLiabilities}
                message={t.noLiabilitiesHint}
                actionLabel={t.addLiability}
                onAction={() => router.push('/(tabs)/zakat/entry-form?kind=liability')}
                className="mb-4"
              />
            )}
          </View>

          <SectionHeader title={t.setup} icon="options-outline" />
          <ZakatSetupCard
            key={`${dashboard.profile.goldPricePerGramMinor}|${
              dashboard.profile.silverPricePerGramMinor
            }|${dashboard.profile.hawlStartDate ?? ''}`}
            gold={priceText(dashboard.profile.goldPricePerGramMinor)}
            silver={priceText(dashboard.profile.silverPricePerGramMinor)}
            hawlStart={dashboard.profile.hawlStartDate ?? ''}
            currency={currency}
            onSave={saveSetup}
          />

          <View
            className="mb-4 flex-row items-start gap-2 rounded-2xl border px-3 py-2.5"
            style={{ borderColor: palette.border, backgroundColor: palette.surfaceMuted }}
          >
            <IconBadge icon="information-circle-outline" color={palette.textMuted} size="sm" />
            <AppText variant="caption" muted className="min-w-0 flex-1 text-[11px]">
              {t.policyNotice}
            </AppText>
          </View>
        </>
      )}
    </Screen>
  );
}
