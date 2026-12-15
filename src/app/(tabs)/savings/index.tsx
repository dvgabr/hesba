import { useMemo, useState } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Alert } from '@/components/common/Alert';

import {
  AppText,
  Card,
  IconBadge,
  IconButton,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SectionHeader,
  SegmentedControl,
  SkeletonList,
  StatePanel,
  type Segment,
} from '@/components/common';
import { SAVINGS_KIND_META } from '@/constants/savings';
import { LiveRatesPanel } from '@/components/savings/LiveRatesPanel';
import { deleteSavingsAsset } from '@/features/savings/repository';
import { useSavings } from '@/features/savings/useSavings';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useIsagha } from '@/hooks/useIsagha';
import { useRates } from '@/hooks/useRates';
import { useStrings } from '@/hooks/useStrings';
import { friendlyError } from '@/services/errors';
import { COLORS } from '@/theme';
import type { SavingsAsset, SavingsKind } from '@/types';
import { formatDate, formatTime } from '@/utils/dates';
import { formatMoney } from '@/utils/money';
import { formatGrams, savingsValuation } from '@/utils/savings';
import type { SavingsAssetValuation } from '@/utils/savings';
import { usePreferencesStore } from '@/store/preferences';
import { useSessionStore } from '@/store/session';

type Filter = 'all' | SavingsKind;

function signedMoney(minor: number, currency: Parameters<typeof formatMoney>[1]): string {
  if (minor === 0) return formatMoney(0, currency);
  return `${minor > 0 ? '+' : '-'}${formatMoney(Math.abs(minor), currency)}`;
}

export default function SavingsScreen() {
  const t = useStrings();
  const { palette } = useAppTheme();
  const currency = usePreferencesStore((state) => state.currency);
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const { assets, loading } = useSavings(householdId);
  const { rates, loading: ratesLoading, enabled: ratesEnabled, refresh: refreshRates } = useRates();
  const { prices: market, refresh: refreshMarket } = useIsagha();
  const [filter, setFilter] = useState<Filter>('all');

  // One control refreshes both feeds: the spot/FX snapshot and the local
  // Egyptian market prices shown in the panel.
  const refreshAllRates = () => {
    refreshRates();
    refreshMarket();
  };

  // Gold and foreign currency are re-priced from today's rates so the headline
  // is a live valuation rather than the value recorded when the row was saved.
  // Gold uses the Egyptian market price when it is available.
  const valuation = useMemo(
    () => savingsValuation(assets, currency, rates, market),
    [assets, currency, rates, market],
  );
  const valuationById = useMemo(
    () => new Map(valuation.assets.map((entry) => [entry.asset.id, entry])),
    [valuation.assets],
  );
  const visible = useMemo(
    () => (filter === 'all' ? assets : assets.filter((asset) => asset.kind === filter)),
    [assets, filter],
  );
  const gainColor =
    valuation.gainMinor > 0
      ? palette.success
      : valuation.gainMinor < 0
        ? palette.danger
        : palette.textMuted;

  /** Positive changes are a gain, negative ones a loss. */
  const gainLabel = (amount: number) =>
    amount > 0 ? t.gain : amount < 0 ? t.loss : t.noChange;

  const kindLabel = (kind: SavingsKind) =>
    kind === 'cash' ? t.kindCash : kind === 'money' ? t.kindMoney : t.kindGold;

  const openForm = (asset?: SavingsAsset) => {
    router.push(
      asset
        ? { pathname: '/savings/form', params: { id: asset.id } }
        : { pathname: '/savings/form' },
    );
  };

  const remove = async (asset: SavingsAsset) => {
    try {
      await deleteSavingsAsset(asset.id);
    } catch (error) {
      Alert.alert(t.deleteSaving, friendlyError(error, t.somethingWrong, t.errors));
    }
  };

  const confirmDelete = (asset: SavingsAsset) => {
    Alert.alert(t.confirmDeleteSaving, asset.name, [
      { text: t.cancel, style: 'cancel' },
      { text: t.deleteSaving, style: 'destructive', onPress: () => void remove(asset) },
    ]);
  };

  const marketLine = (entry: SavingsAssetValuation): string | undefined => {
    if (entry.marketPriceKind === 'goldGram' && entry.marketPriceMinor) {
      return `${formatMoney(entry.marketPriceMinor, entry.marketPriceCurrency ?? entry.currency)} / ${t.gramShort}`;
    }
    if (entry.marketPriceKind === 'exchangeRate' && entry.marketPriceMinor) {
      return `1 ${entry.currency} ≈ ${formatMoney(entry.marketPriceMinor, entry.marketPriceCurrency ?? currency)}`;
    }
    return undefined;
  };

  const detailLine = (entry: SavingsAssetValuation): string => {
    const { asset } = entry;
    if (asset.kind === 'gold') {
      const parts: string[] = [];
      if (asset.grams) parts.push(`${formatGrams(asset.grams)} ${t.gramShort}`);
      if (asset.karat) parts.push(`${asset.karat} ${t.karatShort}`);
      const market = marketLine(entry);
      if (market) parts.push(market);
      return parts.join(' · ');
    }
    if (asset.kind === 'money' && asset.currency !== currency) {
      const market = marketLine(entry);
      if (market) return `${asset.place ?? ''}${asset.place ? ' · ' : ''}${market}`;
    }
    return [asset.place, formatDate(asset.updatedAt)].filter(Boolean).join(' · ');
  };

  const filterOptions: Segment<Filter>[] = [
    { value: 'all', label: t.all },
    { value: 'cash', label: t.kindCash, color: COLORS.emerald },
    { value: 'money', label: t.kindMoney, color: COLORS.blue },
    { value: 'gold', label: t.kindGold, color: COLORS.golden },
  ];

  return (
    <Screen testID="savings-screen">
      <ScreenHeader
        title={t.savings}
        subtitle={t.savingsSubtitle}
        eyebrow={t.overview}
        showMenu
        action={
          <PrimaryButton
            label={t.addSaving}
            icon="add"
            size="sm"
            onPress={() => openForm()}
            testID="add-saving-button"
          />
        }
      />

      <Card className="mb-5" tint={COLORS.golden}>
        <View className="flex-row items-start justify-between gap-3">
          <View className="min-w-0 flex-1">
            <AppText variant="label" muted className="text-[11px]">
              {t.totalSavings}
            </AppText>
            <AppText
              variant="display"
              className="mt-1"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
            >
              {formatMoney(valuation.totalMinor, currency)}
            </AppText>
            {valuation.currencies.length > 1 ? (
              <View className="mt-2 flex-row flex-wrap gap-1.5">
                {valuation.currencies
                  .filter((entry) => entry.currency !== currency)
                  .map((entry) => (
                    <View
                      key={entry.currency}
                      className="rounded-full px-2 py-0.5"
                      style={{ backgroundColor: `${COLORS.golden}16` }}
                    >
                      <AppText variant="caption" className="text-[11px] font-medium">
                        {formatMoney(entry.totalMinor, entry.currency)}
                      </AppText>
                    </View>
                  ))}
              </View>
            ) : null}
            <AppText variant="caption" muted className="mt-1 text-[11px]">
              {`${valuation.count} ${t.savingRecords}`}
            </AppText>
            {valuation.originalTotalMinor > 0 ? (
              <View className="mt-1 flex-row flex-wrap items-center gap-1">
                <AppText
                  variant="caption"
                  className="text-[11px] font-semibold"
                  style={{ color: gainColor }}
                >
                  {`${gainLabel(valuation.gainMinor)}:`}
                </AppText>
                <AppText
                  variant="caption"
                  className="text-[11px] font-semibold"
                  style={{ color: gainColor, writingDirection: 'ltr' }}
                >
                  {`${signedMoney(valuation.gainMinor, currency)}${
                    valuation.gainPercent === undefined
                      ? ''
                      : ` (${valuation.gainPercent >= 0 ? '+' : ''}${valuation.gainPercent.toFixed(1)}%)`
                  }`}
                </AppText>
              </View>
            ) : null}
            {valuation.needsRates ? (
              <AppText variant="caption" muted className="mt-1 text-[10px]">
                {t.ratesUnavailable}
              </AppText>
            ) : null}
          </View>
          <IconBadge icon="wallet-outline" color={COLORS.golden} size="xl" />
        </View>

        <View className="mt-4 flex-row gap-2">
          {(['cash', 'money', 'gold'] as const).map((kind) => {
            const meta = SAVINGS_KIND_META[kind];
            return (
              <View
                key={kind}
                className="min-w-0 flex-1 rounded-xl px-2.5 py-2"
                style={{ backgroundColor: `${meta.color}12` }}
              >
                <View className="flex-row items-center gap-1">
                  <Ionicons name={meta.icon} size={12} color={meta.color} />
                  <AppText variant="caption" muted className="text-[10px]">
                    {kindLabel(kind)}
                  </AppText>
                </View>
                <AppText
                  variant="caption"
                  className="mt-1 text-[12px] font-semibold"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                >
                  {formatMoney(valuation.byKind[kind], currency)}
                </AppText>
              </View>
            );
          })}
        </View>
      </Card>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.refreshRates}
        onPress={refreshAllRates}
        className="mb-5 flex-row items-center gap-2 rounded-xl border px-3 py-2 active:opacity-70"
        style={{ borderColor: palette.border, backgroundColor: palette.surface }}
        testID="savings-rates"
      >
        <Ionicons name="trending-up-outline" size={14} color={COLORS.golden} />
        <View className="min-w-0 flex-1">
          <AppText variant="caption" muted className="text-[11px]" numberOfLines={1}>
            {rates
              ? `${t.ratesUpdated} ${formatTime(rates.fetchedAt)}`
              : !ratesEnabled
                ? t.liveRatesSettingShort
                : ratesLoading
                  ? t.loadingRates
                  : t.ratesUnavailable}
          </AppText>
          <AppText variant="caption" muted className="text-[10px]" numberOfLines={1}>
            {t.ratesHint}
          </AppText>
        </View>
        <Ionicons name="refresh-outline" size={14} color={palette.textMuted} />
      </Pressable>

      <LiveRatesPanel />

      <SegmentedControl
        value={filter}
        options={filterOptions}
        onChange={setFilter}
        testID="savings-filter"
      />

      <SectionHeader
        title={filter === 'all' ? t.savingsBreakdown : kindLabel(filter)}
        icon="pie-chart-outline"
        className="mb-3"
      />

      {loading ? (
        <SkeletonList count={4} />
      ) : visible.length === 0 ? (
        <StatePanel
          kind="empty"
          icon="wallet-outline"
          title={assets.length === 0 ? t.noSavings : t.noSavingsInFilter}
          message={assets.length === 0 ? t.noSavingsHint : t.savingsSubtitle}
          actionLabel={assets.length === 0 ? t.addSaving : undefined}
          onAction={assets.length === 0 ? () => openForm() : undefined}
        />
      ) : (
        <View>
          {visible.map((asset) => {
            const meta = SAVINGS_KIND_META[asset.kind];
            const entry = valuationById.get(asset.id);
            if (!entry) return null;
            const hasGain = entry.originalBaseMinor > 0 && entry.gainMinor !== 0;
            const assetGainColor =
              entry.gainMinor > 0
                ? palette.success
                : entry.gainMinor < 0
                  ? palette.danger
                  : palette.textMuted;
            return (
              <Card
                key={asset.id}
                className="mb-2.5"
                tint={meta.color}
                onPress={() => openForm(asset)}
                testID={`saving-${asset.id}`}
              >
                <View className="flex-row items-start gap-3">
                  <IconBadge icon={meta.icon} color={meta.color} size="lg" />
                  <View className="min-w-0 flex-1">
                    <AppText variant="caption" className="font-semibold" numberOfLines={2}>
                      {asset.name}
                    </AppText>
                    <AppText variant="caption" muted className="mt-0.5 text-[11px]">
                      {detailLine(entry)}
                    </AppText>
                  </View>
                  <View className="shrink-0 items-end">
                    <AppText variant="heading" className="text-[15px]" numberOfLines={1}>
                      {formatMoney(entry.currentValueMinor, entry.currency)}
                    </AppText>
                    <AppText variant="caption" muted className="text-[10px]">
                      {entry.live ? t.liveValue : kindLabel(asset.kind)}
                    </AppText>
                  </View>
                </View>

                {hasGain ? (
                  <View
                    className="mt-2 flex-row items-center justify-between gap-2 rounded-lg px-2.5 py-1.5"
                    style={{ backgroundColor: `${assetGainColor}12` }}
                  >
                    <AppText variant="caption" muted className="text-[11px]">
                      {gainLabel(entry.gainMinor)}
                    </AppText>
                    <AppText
                      variant="caption"
                      className="text-[11px] font-semibold"
                      style={{ color: assetGainColor, writingDirection: 'ltr' }}
                    >
                      {`${signedMoney(entry.gainMinor, currency)}${
                        entry.gainPercent === undefined
                          ? ''
                          : ` (${entry.gainPercent >= 0 ? '+' : ''}${entry.gainPercent.toFixed(1)}%)`
                      }`}
                    </AppText>
                  </View>
                ) : null}

                <View
                  className="mt-3 flex-row items-center justify-end gap-1 border-t pt-2"
                  style={{ borderTopColor: palette.border }}
                >
                  <IconButton
                    icon="pencil-outline"
                    label={t.edit}
                    size="sm"
                    onPress={() => openForm(asset)}
                    testID={`edit-saving-${asset.id}`}
                  />
                  <IconButton
                    icon="trash-outline"
                    label={t.deleteSaving}
                    tone="danger"
                    size="sm"
                    onPress={() => confirmDelete(asset)}
                    testID={`delete-saving-${asset.id}`}
                  />
                </View>
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
