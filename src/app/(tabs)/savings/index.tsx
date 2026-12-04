import { useMemo, useState } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Alert, Pressable, View } from 'react-native';

import {
  AppText,
  Card,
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
import { deleteSavingsAsset } from '@/features/savings/repository';
import { useSavings } from '@/features/savings/useSavings';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useRates } from '@/hooks/useRates';
import { useStrings } from '@/hooks/useStrings';
import { friendlyError } from '@/services/errors';
import { COLORS } from '@/theme';
import type { SavingsAsset, SavingsKind } from '@/types';
import { formatDate, formatTime } from '@/utils/dates';
import { formatMoney } from '@/utils/money';
import { convertMinor } from '@/utils/rates';
import { formatGrams, savingsTotals } from '@/utils/savings';
import { usePreferencesStore } from '@/store/preferences';
import { useSessionStore } from '@/store/session';

type Filter = 'all' | SavingsKind;

export default function SavingsScreen() {
  const t = useStrings();
  const { palette } = useAppTheme();
  const currency = usePreferencesStore((state) => state.currency);
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const { assets, loading } = useSavings(householdId);
  const { rates, loading: ratesLoading, refresh: refreshRates } = useRates();
  const [filter, setFilter] = useState<Filter>('all');

  const totals = useMemo(() => savingsTotals(assets, currency), [assets, currency]);
  // Mixed currencies cannot be added directly; when rates are available they
  // are converted into the preferred currency for one comparable headline.
  const convertedTotal = useMemo(() => {
    if (!rates || totals.currencies.length <= 1) return 0;
    return totals.currencies.reduce(
      (sum, entry) => sum + convertMinor(entry.totalMinor, entry.currency, currency, rates),
      0,
    );
  }, [rates, totals, currency]);
  const showConverted =
    convertedTotal > 0 && totals.currencies.some((entry) => entry.currency !== currency);
  const visible = useMemo(
    () => (filter === 'all' ? assets : assets.filter((asset) => asset.kind === filter)),
    [assets, filter],
  );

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
      Alert.alert(t.deleteSaving, friendlyError(error, t.somethingWrong));
    }
  };

  const confirmDelete = (asset: SavingsAsset) => {
    Alert.alert(t.confirmDeleteSaving, asset.name, [
      { text: t.cancel, style: 'cancel' },
      { text: t.deleteSaving, style: 'destructive', onPress: () => void remove(asset) },
    ]);
  };

  const detailLine = (asset: SavingsAsset) => {
    if (asset.kind === 'gold') {
      const parts: string[] = [];
      if (asset.grams) parts.push(`${formatGrams(asset.grams)} ${t.gramShort}`);
      if (asset.karat) parts.push(`${asset.karat} ${t.karatShort}`);
      if (asset.pricePerGramMinor) {
        parts.push(`${formatMoney(asset.pricePerGramMinor, asset.currency)} / ${t.gramShort}`);
      }
      return parts.join(' · ');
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
              {formatMoney(totals.totalMinor, totals.primaryCurrency)}
            </AppText>
            {totals.currencies.length > 1 ? (
              <View className="mt-2 flex-row flex-wrap gap-1.5">
                {totals.currencies
                  .filter((entry) => entry.currency !== totals.primaryCurrency)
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
              {`${totals.count} ${t.savingRecords}`}
            </AppText>
            {showConverted ? (
              <AppText
                variant="caption"
                className="mt-1 text-[11px] font-semibold"
                style={{ color: COLORS.golden }}
              >
                {`≈ ${formatMoney(convertedTotal, currency)}`}
              </AppText>
            ) : null}
          </View>
          <View
            className="h-12 w-12 items-center justify-center rounded-2xl"
            style={{ backgroundColor: `${COLORS.golden}1A` }}
          >
            <Ionicons name="wallet-outline" size={22} color={COLORS.golden} />
          </View>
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
                  {formatMoney(totals.byKind[kind], totals.primaryCurrency)}
                </AppText>
              </View>
            );
          })}
        </View>
      </Card>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.refreshRates}
        onPress={refreshRates}
        className="mb-5 flex-row items-center gap-2 rounded-xl border px-3 py-2 active:opacity-70"
        style={{ borderColor: palette.border, backgroundColor: palette.surface }}
        testID="savings-rates"
      >
        <Ionicons name="trending-up-outline" size={14} color={COLORS.golden} />
        <View className="min-w-0 flex-1">
          <AppText variant="caption" muted className="text-[11px]" numberOfLines={1}>
            {rates
              ? `${t.ratesUpdated} ${formatTime(rates.fetchedAt)}`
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
            return (
              <Card
                key={asset.id}
                className="mb-2.5"
                tint={meta.color}
                onPress={() => openForm(asset)}
                testID={`saving-${asset.id}`}
              >
                <View className="flex-row items-center gap-3">
                  <View
                    className="h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: `${meta.color}1A` }}
                  >
                    <Ionicons name={meta.icon} size={20} color={meta.color} />
                  </View>
                  <View className="min-w-0 flex-1">
                    <AppText variant="caption" className="font-semibold" numberOfLines={1}>
                      {asset.name}
                    </AppText>
                    <AppText variant="caption" muted className="text-[11px]" numberOfLines={1}>
                      {detailLine(asset)}
                    </AppText>
                  </View>
                  <View className="shrink-0 items-end">
                    <AppText variant="heading" className="text-[15px]">
                      {formatMoney(asset.amountMinor, asset.currency)}
                    </AppText>
                    <AppText variant="caption" muted className="text-[10px]">
                      {kindLabel(asset.kind)}
                    </AppText>
                  </View>
                </View>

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
