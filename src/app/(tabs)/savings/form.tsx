import { useEffect, useMemo, useState } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useForm, useWatch } from 'react-hook-form';

import {
  AppText,
  BackToHomeButton,
  Card,
  DetailRow,
  IconButton,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SegmentedControl,
  StatePanel,
  TextField,
} from '@/components/common';
import { LiveRatesPanel } from '@/components/savings/LiveRatesPanel';
import { SAVINGS_KIND_META } from '@/constants/savings';
import {
  createSavingsAsset,
  updateSavingsAsset,
} from '@/features/savings/repository';
import { useSavings } from '@/features/savings/useSavings';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useIsagha } from '@/hooks/useIsagha';
import { useRates } from '@/hooks/useRates';
import { useStrings } from '@/hooks/useStrings';
import { useFieldError } from '@/hooks/useFieldError';
import { friendlyError } from '@/services/errors';
import { COLORS } from '@/theme';
import {
  CURRENCIES,
  type CurrencyCode,
  type SavingsAsset,
  type SavingsKind,
} from '@/types';
import { formatTime } from '@/utils/dates';
import { fromMinor, formatMoney, toMinor } from '@/utils/money';
import { paramValue } from '@/utils/params';
import { goBackTo } from '@/utils/navigation';
import { goldGramPriceMinorFor } from '@/utils/goldPrice';
import { convertMinor } from '@/utils/rates';
import { goldValueMinor } from '@/utils/savings';
import {
  savingsFormSchema,
  type SavingsFormInput,
  type SavingsFormValues,
} from '@/utils/validation';
import { usePreferencesStore } from '@/store/preferences';
import { useSessionStore } from '@/store/session';

const KINDS: readonly SavingsKind[] = ['cash', 'money', 'gold'];
const KARATS = ['14', '18', '21', '22', '24'] as const;
const decimalRegex = /^\d+(?:\.\d{1,3})?$/;
const moneyRegex = /^\d+(?:\.\d{1,2})?$/;

/** Converts a stored record back into the string fields the form edits. */
function toFormValues(asset: SavingsAsset | undefined, fallbackCurrency: CurrencyCode): SavingsFormInput {
  if (!asset) {
    return {
      kind: 'cash',
      name: '',
      currency: fallbackCurrency,
      amount: '',
      grams: '',
      karat: '21',
      pricePerGram: '',
      place: '',
      notes: '',
    };
  }
  return {
    kind: asset.kind,
    name: asset.name,
    currency: asset.currency ?? fallbackCurrency,
    amount: asset.kind === 'gold' ? '' : fromMinor(asset.amountMinor).toFixed(2),
    grams: asset.grams ? String(asset.grams) : '',
    karat: String(asset.karat ?? 21),
    pricePerGram: asset.pricePerGramMinor
      ? fromMinor(asset.pricePerGramMinor).toFixed(2)
      : '',
    place: asset.place ?? '',
    notes: asset.notes ?? '',
  };
}

export default function SavingsFormScreen() {
  const t = useStrings();
  const fieldError = useFieldError();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = paramValue(params.id);
  const { palette } = useAppTheme();
  const preferredCurrency = usePreferencesStore((state) => state.currency);
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const uid = useSessionStore((state) => state.session?.uid ?? '');
  const { assets, loading } = useSavings(householdId);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const asset = useMemo(
    () => (id ? assets.find((row) => row.id === id) : undefined),
    [assets, id],
  );

  const form = useForm<SavingsFormInput, unknown, SavingsFormValues>({
    resolver: zodResolver(savingsFormSchema),
    defaultValues: toFormValues(asset, preferredCurrency),
  });

  // Edit mode is reached with only an id in the URL, so the stored values are
  // applied once the local store delivers the record.
  useEffect(() => {
    if (asset) form.reset(toFormValues(asset, preferredCurrency));
  }, [asset, form, preferredCurrency]);

  const kind = useWatch({ control: form.control, name: 'kind' }) ?? 'cash';
  const name = useWatch({ control: form.control, name: 'name' }) ?? '';
  const currency = useWatch({ control: form.control, name: 'currency' }) ?? preferredCurrency;
  const amount = useWatch({ control: form.control, name: 'amount' }) ?? '';
  const grams = useWatch({ control: form.control, name: 'grams' }) ?? '';
  const karat = useWatch({ control: form.control, name: 'karat' }) ?? '21';
  const pricePerGram = useWatch({ control: form.control, name: 'pricePerGram' }) ?? '';
  const place = useWatch({ control: form.control, name: 'place' }) ?? '';
  const notes = useWatch({ control: form.control, name: 'notes' }) ?? '';
  const { rates, loading: ratesLoading, error: ratesError, refresh: refreshRates } = useRates();
  const {
    prices: market,
    loading: marketLoading,
    refresh: refreshMarket,
  } = useIsagha();
  // Market prices only replace the field while the user has not typed a price.
  const [autoPrice, setAutoPrice] = useState(() => !id);

  // The Egyptian market price is the dealer quote a holding here can be sold
  // at; the global spot price is only used when the market data is missing.
  const marketMinor = useMemo(() => {
    if (kind !== 'gold') return 0;
    const karatValue = Number(karat);
    if (!Number.isInteger(karatValue) || karatValue < 1 || karatValue > 24) return 0;
    return goldGramPriceMinorFor(rates, market, currency, karatValue) ?? 0;
  }, [kind, rates, market, currency, karat]);

  // A new gold record is priced from the live market until it is edited by hand.
  useEffect(() => {
    if (kind !== 'gold' || !autoPrice || !marketMinor) return;
    form.setValue('pricePerGram', fromMinor(marketMinor).toFixed(2));
  }, [autoPrice, form, kind, marketMinor]);

  const goldPreviewMinor = useMemo(() => {
    if (!decimalRegex.test(grams) || !moneyRegex.test(pricePerGram)) return 0;
    try {
      return goldValueMinor(Number(grams), toMinor(pricePerGram));
    } catch {
      return 0;
    }
  }, [grams, pricePerGram]);

  const amountPreviewMinor = useMemo(() => {
    if (!moneyRegex.test(amount)) return 0;
    try {
      return toMinor(amount);
    } catch {
      return 0;
    }
  }, [amount]);

  // Cash and money can be recorded in any supported currency; show what it is
  // worth in the preferred currency so totals stay meaningful.
  const convertedMinor = useMemo(() => {
    if (!rates || currency === preferredCurrency) return 0;
    const sourceMinor = kind === 'gold' ? goldPreviewMinor : amountPreviewMinor;
    if (sourceMinor <= 0) return 0;
    return convertMinor(sourceMinor, currency, preferredCurrency, rates);
  }, [rates, currency, preferredCurrency, kind, goldPreviewMinor, amountPreviewMinor]);

  const applyMarketPrice = () => {
    if (!marketMinor) return;
    setAutoPrice(true);
    form.setValue('pricePerGram', fromMinor(marketMinor).toFixed(2));
  };

  const ratesNote = market
    ? `${t.goldMarketSource} · ${formatTime(market.fetchedAt)}`
    : rates
      ? `${t.ratesUpdated} ${formatTime(rates.fetchedAt)}`
      : ratesError
        ? t.ratesUnavailable
        : ratesLoading || marketLoading
          ? t.loadingRates
          : t.ratesUnavailable;

  const kindHint =
    kind === 'cash' ? t.cashHint : kind === 'money' ? t.moneyHint : t.goldHint;

  const submit = async (values: SavingsFormValues) => {
    if (!uid || !householdId) {
      setError(t.setupRequired);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const unchangedBasis =
        Boolean(asset) &&
        asset?.kind === values.kind &&
        asset?.currency === values.currency &&
        asset?.amountMinor === values.amountMinor;
      // Capture the value in the preferred currency at save time. Comparing it
      // with the live value is what makes an FX or gold-price gain visible.
      const originalBaseValueMinor = unchangedBasis
        ? asset?.originalBaseValueMinor
        : values.currency === preferredCurrency
          ? values.amountMinor
          : rates
            ? convertMinor(values.amountMinor, values.currency, preferredCurrency, rates)
            : undefined;
      // Keep the currency that belongs to the preserved basis; only new or
      // changed records are captured in the currently selected currency.
      const originalBaseCurrency = unchangedBasis
        ? asset?.originalBaseCurrency
        : originalBaseValueMinor === undefined
          ? undefined
          : preferredCurrency;
      const input = {
        ...values,
        originalBaseValueMinor,
        originalBaseCurrency,
      };
      if (id) {
        await updateSavingsAsset(id, input);
      } else {
        await createSavingsAsset(uid, input);
      }
      goBackTo('/(tabs)/savings');
    } catch (cause) {
      setError(friendlyError(cause, t.saveError));
    } finally {
      setSubmitting(false);
    }
  };

  const missing = Boolean(id) && !loading && !asset;

  return (
    <Screen
      testID="savings-form-screen"
      footer={
        missing ? undefined : (
          <View className="flex-row gap-2">
            <View className="flex-1">
              <PrimaryButton
                label={t.cancel}
                variant="secondary"
                onPress={() => goBackTo('/(tabs)/savings')}
                testID="cancel-saving-button"
              />
            </View>
            <View className="flex-1">
              <PrimaryButton
                label={t.save}
                icon="checkmark"
                loading={submitting}
                onPress={form.handleSubmit(submit, () => setError(t.fixFields))}
                testID="save-saving-button"
              />
            </View>
          </View>
        )
      }
    >
      <BackToHomeButton />
      <ScreenHeader
        title={id ? t.editSaving : t.addSaving}
        subtitle={id ? asset?.name : t.savingsSubtitle}
        eyebrow={t.savings}
      />

      {missing ? (
        <StatePanel kind="error" title={t.somethingWrong} message={t.noSavings} />
      ) : (
        <>
          {error ? (
            <StatePanel kind="error" title={t.somethingWrong} message={error} className="mb-4" />
          ) : null}
          <Card className="mb-4">
            <AppText variant="caption" className="mb-3 font-medium">
              {t.savingKind}
            </AppText>
            <View className="flex-row gap-2">
              {KINDS.map((option) => {
                const optionMeta = SAVINGS_KIND_META[option];
                const selected = kind === option;
                const label =
                  option === 'cash' ? t.kindCash : option === 'money' ? t.kindMoney : t.kindGold;
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={label}
                    onPress={() => form.setValue('kind', option)}
                    className="min-h-[76px] flex-1 items-center justify-center rounded-xl border px-2 py-3 active:opacity-75"
                    style={{
                      borderColor: selected ? optionMeta.color : palette.border,
                      backgroundColor: selected ? `${optionMeta.color}14` : palette.surface,
                    }}
                    testID={`saving-kind-${option}`}
                  >
                    <Ionicons
                      name={optionMeta.icon}
                      size={21}
                      color={selected ? optionMeta.color : palette.textMuted}
                    />
                    <AppText
                      variant="caption"
                      className={`mt-1 text-center ${selected ? 'font-semibold' : ''}`}
                      style={{ color: selected ? optionMeta.color : palette.textMuted }}
                    >
                      {label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
            <AppText variant="caption" muted className="mt-3 text-[12px]">
              {kindHint}
            </AppText>
          </Card>

          <Card className="mb-4">
            <TextField
              label={t.savingName}
              value={name}
              onChangeText={(value) => form.setValue('name', value)}
              onBlur={() => void form.trigger('name')}
              error={fieldError(form.formState.errors.name?.message)}
              hint={t.savingNameHint}
              icon="pricetag-outline"
              autoFocus={!id}
              testID="saving-name-input"
            />

            <AppText variant="caption" className="mb-2 font-medium">
              {t.currency}
            </AppText>
            <SegmentedControl
              value={currency}
              options={CURRENCIES.map((code) => ({ value: code, label: code }))}
              onChange={(value: CurrencyCode) => form.setValue('currency', value)}
              className="mb-4"
              scrollable={false}
              testID="saving-currency-picker"
            />

            <LiveRatesPanel />

            {kind === 'gold' ? (
              <>
                <TextField
                  label={t.weightGrams}
                  value={grams}
                  onChangeText={(value) => form.setValue('grams', value)}
                  onBlur={() => void form.trigger('grams')}
                  error={fieldError(form.formState.errors.grams?.message)}
                  keyboardType="decimal-pad"
                  direction="ltr"
                  icon="scale-outline"
                  testID="saving-grams-input"
                />

                <AppText variant="caption" className="mb-2 font-medium">
                  {t.karat}
                </AppText>
                <SegmentedControl
                  value={karat}
                  options={KARATS.map((value) => ({ value, label: value }))}
                  onChange={(value) => form.setValue('karat', value)}
                  className="mb-4"
                  scrollable={false}
                  testID="saving-karat-picker"
                />

                <TextField
                  label={t.pricePerGram}
                  value={pricePerGram}
                  onChangeText={(value) => {
                    setAutoPrice(false);
                    form.setValue('pricePerGram', value);
                  }}
                  onBlur={() => void form.trigger('pricePerGram')}
                  error={fieldError(form.formState.errors.pricePerGram?.message)}
                  keyboardType="decimal-pad"
                  direction="ltr"
                  hint={t.goldValueHint}
                  icon="cash-outline"
                  rightAccessory={
                    <AppText variant="caption" muted>
                      {currency}
                    </AppText>
                  }
                  testID="saving-price-input"
                />

                <View
                  className="mb-4 rounded-xl border px-3 py-2.5"
                  style={{
                    borderColor: `${COLORS.golden}33`,
                    backgroundColor: `${COLORS.golden}0D`,
                  }}
                >
                  <View className="flex-row items-center justify-between gap-2">
                    <View className="min-w-0 flex-1">
                      <AppText variant="caption" muted className="text-[11px]">
                        {t.marketGoldPrice}
                      </AppText>
                      <AppText variant="caption" className="font-semibold">
                        {marketMinor > 0
                          ? `${formatMoney(marketMinor, currency)} / ${t.gramShort}`
                          : ratesLoading || marketLoading
                            ? t.loadingRates
                            : t.ratesUnavailable}
                      </AppText>
                    </View>
                    {marketMinor > 0 ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t.useMarketPrice}
                        onPress={applyMarketPrice}
                        className="rounded-full px-2.5 py-1.5 active:opacity-70"
                        style={{ backgroundColor: `${COLORS.golden}1F` }}
                        testID="use-market-price"
                      >
                        <AppText
                          variant="caption"
                          className="font-semibold"
                          style={{ color: COLORS.golden }}
                        >
                          {t.useMarketPrice}
                        </AppText>
                      </Pressable>
                    ) : null}
                    <IconButton
                      icon="refresh-outline"
                      label={t.refreshRates}
                      size="sm"
                      filled={false}
                      onPress={() => {
                        refreshRates();
                        refreshMarket();
                      }}
                      testID="refresh-rates"
                    />
                  </View>
                  <AppText variant="caption" muted className="mt-1 text-[10px]">
                    {ratesNote}
                  </AppText>
                </View>

                {goldPreviewMinor > 0 ? (
                  <View
                    className="mb-4 rounded-xl px-3 py-2.5"
                    style={{ backgroundColor: `${COLORS.golden}12` }}
                  >
                    <DetailRow
                      label={t.savingValue}
                      value={formatMoney(goldPreviewMinor, currency)}
                      emphasized
                    />
                    {convertedMinor > 0 ? (
                      <AppText variant="caption" muted className="mt-1 text-[11px]">
                        {`≈ ${formatMoney(convertedMinor, preferredCurrency)}`}
                      </AppText>
                    ) : null}
                  </View>
                ) : null}
              </>
            ) : (
              <>
                <TextField
                  label={t.amount}
                  value={amount}
                  onChangeText={(value) => form.setValue('amount', value)}
                  onBlur={() => void form.trigger('amount')}
                  error={fieldError(form.formState.errors.amount?.message)}
                  keyboardType="decimal-pad"
                  direction="ltr"
                  icon="cash-outline"
                  rightAccessory={
                    <AppText variant="caption" muted>
                      {currency}
                    </AppText>
                  }
                  testID="saving-amount-input"
                />
                {convertedMinor > 0 ? (
                  <AppText variant="caption" muted className="mb-4 text-[11px]">
                    {`≈ ${formatMoney(convertedMinor, preferredCurrency)}`}
                  </AppText>
                ) : null}
              </>
            )}

            <TextField
              label={`${t.place} (${t.optional})`}
              value={place}
              onChangeText={(value) => form.setValue('place', value)}
              placeholder={t.placeHint}
              icon="location-outline"
              autoFocus={false}
              testID="saving-place-input"
            />

            <TextField
              label={`${t.notes} (${t.optional})`}
              value={notes}
              onChangeText={(value) => form.setValue('notes', value)}
              multiline
              containerClassName="mb-0"
              testID="saving-notes-input"
            />
          </Card>
        </>
      )}
    </Screen>
  );
}
