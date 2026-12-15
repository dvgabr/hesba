import { useEffect, useMemo, useState } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useForm, useWatch } from 'react-hook-form';

import {
  AppText,
  BackToHomeButton,
  Card,
  DatePicker,
  DetailRow,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SegmentedControl,
  SkeletonList,
  StatePanel,
  TextField,
  type Segment,
} from '@/components/common';
import { ZAKAT_ASSET_META, ZAKAT_LIABILITY_META } from '@/constants/zakat';
import { todayIso } from '@/features/zakat/calculations';
import { assetTypeLabel, liabilityTypeLabel } from '@/features/zakat/format';
import {
  assetFormSchema,
  liabilityFormSchema,
  toPositiveMinor,
  type AssetFormInput,
  type AssetFormValues,
  type LiabilityFormInput,
  type LiabilityFormValues,
} from '@/features/zakat/forms';
import {
  createZakatAsset,
  createZakatLiability,
  updateZakatAsset,
  updateZakatLiability,
  updateZakatProfile,
  type ZakatAssetInput,
  type ZakatLiabilityInput,
} from '@/features/zakat/repository';
import { useZakat } from '@/features/zakat/useZakat';
import { useZakatStrings } from '@/features/zakat/useZakatStrings';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useFieldError } from '@/hooks/useFieldError';
import { friendlyError } from '@/services/errors';
import { useSessionStore } from '@/store/session';
import type {
  CurrencyCode,
  ZakatAsset,
  ZakatAssetType,
  ZakatLiability,
  ZakatLiabilityType,
} from '@/types';
import { CURRENCIES } from '@/types';
import { formatMoney, fromMinor, toMinor } from '@/utils/money';
import { paramValue } from '@/utils/params';

type EntryKind = 'asset' | 'liability';

/**
 * Zakat wealth comes from Savings, so only the two kinds Savings can hold are
 * created here. An older record of another type stays editable.
 */
const ASSET_TYPES: readonly ZakatAssetType[] = ['cash', 'gold'];

function assetDefaults(
  asset: ZakatAsset | undefined,
  baseCurrency: CurrencyCode,
  goldPriceMinor: number,
): AssetFormInput {
  return {
    type: asset?.type ?? 'cash',
    name: asset?.name ?? '',
    currency: asset?.currency ?? baseCurrency,
    amount:
      asset && asset.valueMinor > 0
        ? fromMinor(asset.originalAmountMinor ?? asset.valueMinor).toFixed(2)
        : '',
    fxRate: asset?.fxRate ? String(asset.fxRate) : '',
    grams: asset?.grams ? String(asset.grams) : '',
    karat: asset?.karat ? String(asset.karat) : '24',
    purity: asset?.purity ? String(asset.purity) : '0.999',
    pricePerGram: goldPriceMinor > 0 ? fromMinor(goldPriceMinor).toFixed(2) : '',
    investmentKind: asset?.investmentKind ?? 'trading',
    collectability: asset?.collectability ?? 'collectible',
    debtor: asset?.debtor ?? '',
    expectedCollectionDate: asset?.expectedCollectionDate ?? '',
    isZakatable: asset?.isZakatable ?? true,
    notes: asset?.notes ?? '',
  };
}

function liabilityDefaults(liability: ZakatLiability | undefined): LiabilityFormInput {
  return {
    description: liability?.description ?? '',
    type: liability?.type ?? 'debt',
    total: liability ? fromMinor(liability.totalMinor).toFixed(2) : '',
    due: liability ? fromMinor(liability.dueMinor).toFixed(2) : '0',
    dueDate: liability?.dueDate ?? '',
    notes: liability?.notes ?? '',
  };
}

export default function ZakatEntryFormScreen() {
  const t = useZakatStrings();
  const fieldError = useFieldError();
  const { palette } = useAppTheme();
  const params = useLocalSearchParams<{ id?: string | string[]; kind?: string | string[] }>();
  const id = paramValue(params.id);
  const uid = useSessionStore((state) => state.session.uid);
  const { state, loading } = useZakat();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const asset = useMemo(
    () => (id ? state.assets.find((row) => row.id === id) : undefined),
    [id, state.assets],
  );
  const liability = useMemo(
    () => (id ? state.liabilities.find((row) => row.id === id) : undefined),
    [id, state.liabilities],
  );
  const editingKind: EntryKind | undefined = asset
    ? 'asset'
    : liability
      ? 'liability'
      : undefined;
  const requestedKind: EntryKind =
    paramValue(params.kind) === 'liability' ? 'liability' : 'asset';
  const [kindChoice, setKindChoice] = useState<EntryKind | undefined>();
  // A saved record decides its own kind; otherwise the last toggle or the
  // route parameter wins. Nothing has to be copied into state to stay in sync.
  const kind: EntryKind = editingKind ?? kindChoice ?? requestedKind;

  const baseCurrency = state.profile.currency;
  const goldPriceMinor = state.profile.goldPricePerGramMinor;
  const assetForm = useForm<AssetFormInput, unknown, AssetFormValues>({
    resolver: zodResolver(assetFormSchema),
    defaultValues: assetDefaults(asset, baseCurrency, goldPriceMinor),
  });
  const liabilityForm = useForm<LiabilityFormInput, unknown, LiabilityFormValues>({
    resolver: zodResolver(liabilityFormSchema),
    defaultValues: liabilityDefaults(liability),
  });

  useEffect(() => {
    assetForm.reset(assetDefaults(asset, baseCurrency, goldPriceMinor));
  }, [asset, assetForm, baseCurrency, goldPriceMinor]);

  useEffect(() => {
    liabilityForm.reset(liabilityDefaults(liability));
  }, [liability, liabilityForm]);

  const type = useWatch({ control: assetForm.control, name: 'type' }) ?? 'cash';
  const name = useWatch({ control: assetForm.control, name: 'name' }) ?? '';
  const currency = useWatch({ control: assetForm.control, name: 'currency' }) ?? baseCurrency;
  const amount = useWatch({ control: assetForm.control, name: 'amount' }) ?? '';
  const fxRate = useWatch({ control: assetForm.control, name: 'fxRate' }) ?? '';
  const grams = useWatch({ control: assetForm.control, name: 'grams' }) ?? '';
  const karat = useWatch({ control: assetForm.control, name: 'karat' }) ?? '24';
  const purity = useWatch({ control: assetForm.control, name: 'purity' }) ?? '0.999';
  const goldPrice = useWatch({ control: assetForm.control, name: 'pricePerGram' }) ?? '';
  const notes = useWatch({ control: assetForm.control, name: 'notes' }) ?? '';

  const liabilityType = useWatch({ control: liabilityForm.control, name: 'type' }) ?? 'debt';
  const description =
    useWatch({ control: liabilityForm.control, name: 'description' }) ?? '';
  const total = useWatch({ control: liabilityForm.control, name: 'total' }) ?? '';
  const due = useWatch({ control: liabilityForm.control, name: 'due' }) ?? '0';
  const liabilityDueDate = useWatch({ control: liabilityForm.control, name: 'dueDate' }) ?? '';
  const liabilityNotes = useWatch({ control: liabilityForm.control, name: 'notes' }) ?? '';

  const assetTypeOptions: Segment<ZakatAssetType>[] = useMemo(() => {
    const types =
      asset && !ASSET_TYPES.includes(asset.type) ? [asset.type, ...ASSET_TYPES] : ASSET_TYPES;
    return types.map((value) => ({
      value,
      label: assetTypeLabel(value, t),
      color: ZAKAT_ASSET_META[value].color,
      icon: ZAKAT_ASSET_META[value].icon,
    }));
  }, [asset, t]);
  const liabilityTypeOptions: Segment<ZakatLiabilityType>[] = (
    ['debt', 'loan', 'installment', 'other'] as const
  ).map((value) => ({
    value,
    label: liabilityTypeLabel(value, t),
    color: ZAKAT_LIABILITY_META[value].color,
    icon: ZAKAT_LIABILITY_META[value].icon,
  }));
  const currencyOptions: Segment<CurrencyCode>[] = CURRENCIES.map((value) => ({
    value,
    label: value,
  }));

  /** 24k value of the gold holding described by the visible fields. */
  const goldValuePreviewMinor = useMemo(() => {
    const priceMinor = toPositiveMinor(goldPrice);
    const karatValue = Number(karat);
    const gramsValue = Number(grams);
    if (!priceMinor || !Number.isFinite(karatValue) || !Number.isFinite(gramsValue)) return 0;
    if (karatValue < 1 || karatValue > 24 || gramsValue <= 0) return 0;
    return Math.round(gramsValue * (karatValue / 24) * priceMinor);
  }, [goldPrice, karat, grams]);

  const saveAsset = async (values: AssetFormValues) => {
    setError(null);
    const isGold = values.type === 'gold';
    const isMetal = isGold || values.type === 'silver';
    const typedAmount = values.amount ? toPositiveMinor(values.amount) : undefined;
    const parsedRate = values.fxRate ? Number(values.fxRate) : undefined;
    let valueMinor = typedAmount ?? 0;
    let fxRateValue: number | undefined;

    if (!isMetal && values.currency !== baseCurrency) {
      if (!parsedRate || !Number.isFinite(parsedRate) || parsedRate <= 0) {
        assetForm.setError('fxRate', { message: t.exchangeRateHint });
        return;
      }
      fxRateValue = parsedRate;
      valueMinor = Math.round(valueMinor * parsedRate);
    }

    // Gold is valued from its weight, karat and the 24k gram price, so it never
    // lands in the list as a zero-value holding.
    const goldPriceMinorValue = isGold ? toPositiveMinor(values.pricePerGram) : undefined;
    if (isGold) {
      if (!goldPriceMinorValue) {
        assetForm.setError('pricePerGram', { message: t.goldPricePerGram });
        return;
      }
      valueMinor = Math.round(Number(values.grams) * (Number(values.karat) / 24) * goldPriceMinorValue);
    }

    const input: ZakatAssetInput = {
      name: values.name,
      type: values.type,
      currency: isMetal ? baseCurrency : values.currency,
      valueMinor,
      originalAmountMinor:
        !isMetal && values.currency !== baseCurrency ? typedAmount : undefined,
      fxRate: fxRateValue,
      grams: isMetal ? Number(values.grams) : undefined,
      karat: isGold ? Number(values.karat) : undefined,
      purity: values.type === 'silver' ? Number(values.purity) : undefined,
      investmentKind: values.type === 'investment' ? 'trading' : undefined,
      collectability: values.type === 'receivable' ? 'collectible' : undefined,
      isZakatable: true,
      notes: values.notes,
    };

    setSubmitting(true);
    try {
      // The repository values gold from the profile price, so the entered price
      // has to be stored before the record is written.
      if (isGold && goldPriceMinorValue && goldPriceMinorValue !== goldPriceMinor) {
        await updateZakatProfile(uid, {
          goldPricePerGramMinor: goldPriceMinorValue,
          pricesSource: 'manual',
        });
      }
      if (id) {
        await updateZakatAsset(uid, id, input);
      } else {
        await createZakatAsset(uid, input);
        // Start the Hawl on the day the first asset is recorded; the dashboard
        // shows the date and lets the user correct it.
        if (!state.profile.hawlStartDate) {
          await updateZakatProfile(uid, { hawlStartDate: todayIso() });
        }
      }
      router.replace('/(tabs)/zakat');
    } catch (cause) {
      setError(friendlyError(cause, t.somethingWrong));
    } finally {
      setSubmitting(false);
    }
  };

  const saveLiability = async (values: LiabilityFormValues) => {
    setError(null);
    const input: ZakatLiabilityInput = {
      description: values.description,
      type: values.type,
      totalMinor: toMinor(values.total),
      dueMinor: toMinor(values.due),
      dueDate: values.dueDate,
      notes: values.notes,
    };
    setSubmitting(true);
    try {
      if (id) {
        await updateZakatLiability(uid, id, input);
      } else {
        await createZakatLiability(uid, input);
      }
      router.replace('/(tabs)/zakat');
    } catch (cause) {
      setError(friendlyError(cause, t.somethingWrong));
    } finally {
      setSubmitting(false);
    }
  };

  const missing = Boolean(id) && !loading && !asset && !liability;
  const editing = Boolean(id);

  return (
    <Screen
      testID="zakat-entry-form-screen"
      footer={
        missing ? undefined : (
          <View className="flex-row gap-2">
            <View className="flex-1">
              <PrimaryButton
                label={t.cancel}
                variant="secondary"
                onPress={() => router.replace('/(tabs)/zakat')}
                testID="cancel-zakat-entry-button"
              />
            </View>
            <View className="flex-1">
              <PrimaryButton
                label={t.save}
                icon="checkmark"
                loading={submitting}
                onPress={
                  kind === 'asset'
                    ? assetForm.handleSubmit(saveAsset, () => setError(t.fixFields))
                    : liabilityForm.handleSubmit(saveLiability, () => setError(t.fixFields))
                }
                testID="save-zakat-entry-button"
              />
            </View>
          </View>
        )
      }
    >
      <BackToHomeButton returnTo="/(tabs)/zakat" />
      <ScreenHeader
        title={editing ? t.edit : t.add}
        subtitle={kind === 'asset' ? t.assetsSubtitle : t.liabilitiesSubtitle}
        eyebrow={t.zakat}
      />

      {loading ? (
        <SkeletonList count={4} />
      ) : missing ? (
        <StatePanel kind="error" title={t.somethingWrong} message={t.noAssets} />
      ) : (
        <>
          {error ? (
            <StatePanel kind="error" title={t.somethingWrong} message={error} className="mb-4" />
          ) : null}

          {!editing ? (
            <View className="mb-4">
              <SegmentedControl
                value={kind}
                options={[
                  { value: 'asset', label: t.kindWealth, icon: 'wallet-outline' },
                  { value: 'liability', label: t.kindDebt, icon: 'card-outline' },
                ]}
                onChange={(value: EntryKind) => {
                  setError(null);
                  setKindChoice(value);
                }}
                scrollable={false}
                testID="zakat-entry-kind-picker"
              />
            </View>
          ) : null}

          {kind === 'asset' ? (
            <>
              <Card className="mb-4">
                <AppText variant="caption" className="mb-2 font-medium">
                  {t.assetType}
                </AppText>
                <SegmentedControl
                  value={type}
                  options={assetTypeOptions}
                  onChange={(value: ZakatAssetType) => assetForm.setValue('type', value)}
                  className="mb-4"
                  testID="zakat-asset-type-picker"
                />
                <TextField
                  label={t.assetName}
                  value={name}
                  onChangeText={(value) => assetForm.setValue('name', value)}
                  onBlur={() => void assetForm.trigger('name')}
                  error={fieldError(assetForm.formState.errors.name?.message)}
                  hint={t.assetNameHint}
                  icon="pricetag-outline"
                  autoFocus={!id}
                  testID="zakat-asset-name-input"
                />
              </Card>

              <Card className="mb-4">
                {type === 'gold' ? (
                  <>
                    <TextField
                      label={t.goldWeight}
                      value={grams}
                      onChangeText={(value) => assetForm.setValue('grams', value)}
                      onBlur={() => void assetForm.trigger('grams')}
                      error={fieldError(assetForm.formState.errors.grams?.message)}
                      keyboardType="decimal-pad"
                      direction="ltr"
                      rightAccessory={<AppText variant="caption" muted>{t.grams}</AppText>}
                      testID="zakat-gold-grams-input"
                    />
                    <TextField
                      label={t.goldKarat}
                      value={karat}
                      onChangeText={(value) => assetForm.setValue('karat', value)}
                      onBlur={() => void assetForm.trigger('karat')}
                      error={fieldError(assetForm.formState.errors.karat?.message)}
                      keyboardType="number-pad"
                      direction="ltr"
                      testID="zakat-gold-karat-input"
                    />
                    <TextField
                      label={t.goldPricePerGram}
                      value={goldPrice}
                      onChangeText={(value) => assetForm.setValue('pricePerGram', value)}
                      onBlur={() => void assetForm.trigger('pricePerGram')}
                      error={fieldError(assetForm.formState.errors.pricePerGram?.message)}
                      keyboardType="decimal-pad"
                      direction="ltr"
                      rightAccessory={<AppText variant="caption" muted>{baseCurrency}</AppText>}
                      hint={t.goldPriceHint}
                      containerClassName={goldValuePreviewMinor > 0 ? 'mb-3' : 'mb-0'}
                      testID="zakat-gold-price-input"
                    />
                    {goldValuePreviewMinor > 0 ? (
                      <View className="rounded-xl px-3 py-2.5" style={{ backgroundColor: palette.surfaceMuted }}>
                        <DetailRow
                          label={t.goldValue}
                          value={formatMoney(goldValuePreviewMinor, baseCurrency)}
                          emphasized
                        />
                      </View>
                    ) : null}
                  </>
                ) : type === 'silver' ? (
                  <>
                    <TextField
                      label={t.silverWeight}
                      value={grams}
                      onChangeText={(value) => assetForm.setValue('grams', value)}
                      onBlur={() => void assetForm.trigger('grams')}
                      error={fieldError(assetForm.formState.errors.grams?.message)}
                      keyboardType="decimal-pad"
                      direction="ltr"
                      rightAccessory={<AppText variant="caption" muted>{t.grams}</AppText>}
                      testID="zakat-silver-grams-input"
                    />
                    <TextField
                      label={t.silverPurity}
                      value={purity}
                      onChangeText={(value) => assetForm.setValue('purity', value)}
                      onBlur={() => void assetForm.trigger('purity')}
                      error={fieldError(assetForm.formState.errors.purity?.message)}
                      hint={t.silverPurityHint}
                      keyboardType="decimal-pad"
                      direction="ltr"
                      containerClassName="mb-0"
                      testID="zakat-silver-purity-input"
                    />
                  </>
                ) : (
                  <>
                    <AppText variant="caption" className="mb-2 font-medium">
                      {t.currency}
                    </AppText>
                    <SegmentedControl
                      value={currency}
                      options={currencyOptions}
                      onChange={(value: CurrencyCode) => assetForm.setValue('currency', value)}
                      className="mb-4"
                      scrollable={false}
                      testID="zakat-asset-currency-picker"
                    />
                    <TextField
                      label={t.amount}
                      value={amount}
                      onChangeText={(value) => assetForm.setValue('amount', value)}
                      onBlur={() => void assetForm.trigger('amount')}
                      error={fieldError(assetForm.formState.errors.amount?.message)}
                      keyboardType="decimal-pad"
                      direction="ltr"
                      rightAccessory={<AppText variant="caption" muted>{currency}</AppText>}
                      testID="zakat-asset-amount-input"
                    />
                    {currency !== baseCurrency ? (
                      <TextField
                        label={t.exchangeRate.replace('{currency}', baseCurrency)}
                        value={fxRate}
                        onChangeText={(value) => assetForm.setValue('fxRate', value)}
                        onBlur={() => void assetForm.trigger('fxRate')}
                        error={fieldError(assetForm.formState.errors.fxRate?.message)}
                        hint={t.exchangeRateHint.replace('{currency}', baseCurrency)}
                        keyboardType="decimal-pad"
                        direction="ltr"
                        containerClassName="mb-0"
                        testID="zakat-asset-rate-input"
                      />
                    ) : null}
                  </>
                )}
              </Card>

              <Card className="mb-4">
                <TextField
                  label={`${t.notes} (${t.optional})`}
                  value={notes}
                  onChangeText={(value) => assetForm.setValue('notes', value)}
                  multiline
                  containerClassName="mb-0"
                  testID="zakat-asset-notes-input"
                />
              </Card>
            </>
          ) : (
            <>
              <Card className="mb-4">
                <AppText variant="caption" className="mb-2 font-medium">
                  {t.liabilityType}
                </AppText>
                <SegmentedControl
                  value={liabilityType}
                  options={liabilityTypeOptions}
                  onChange={(value: ZakatLiabilityType) =>
                    liabilityForm.setValue('type', value)
                  }
                  className="mb-4"
                  scrollable={false}
                  testID="zakat-liability-type-picker"
                />
                <TextField
                  label={t.liabilityDescription}
                  value={description}
                  onChangeText={(value) => liabilityForm.setValue('description', value)}
                  onBlur={() => void liabilityForm.trigger('description')}
                  error={fieldError(liabilityForm.formState.errors.description?.message)}
                  icon="document-text-outline"
                  autoFocus={!id}
                  testID="zakat-liability-description-input"
                />
                <TextField
                  label={t.liabilityTotal}
                  value={total}
                  onChangeText={(value) => liabilityForm.setValue('total', value)}
                  onBlur={() => void liabilityForm.trigger('total')}
                  error={fieldError(liabilityForm.formState.errors.total?.message)}
                  keyboardType="decimal-pad"
                  direction="ltr"
                  rightAccessory={<AppText variant="caption" muted>{baseCurrency}</AppText>}
                  testID="zakat-liability-total-input"
                />
                <TextField
                  label={t.liabilityDue}
                  value={due}
                  onChangeText={(value) => liabilityForm.setValue('due', value)}
                  onBlur={() => void liabilityForm.trigger('due')}
                  error={fieldError(liabilityForm.formState.errors.due?.message)}
                  hint={t.liabilityDueHint}
                  keyboardType="decimal-pad"
                  direction="ltr"
                  rightAccessory={<AppText variant="caption" muted>{baseCurrency}</AppText>}
                  testID="zakat-liability-due-input"
                />
                <DatePicker
                  label={t.liabilityDueDate}
                  value={liabilityDueDate}
                  onChange={(next) => {
                    liabilityForm.setValue('dueDate', next);
                    void liabilityForm.trigger('dueDate');
                  }}
                  testID="zakat-liability-date"
                />
              </Card>

              <Card className="mb-4">
                <TextField
                  label={`${t.notes} (${t.optional})`}
                  value={liabilityNotes}
                  onChangeText={(value) => liabilityForm.setValue('notes', value)}
                  multiline
                  containerClassName="mb-0"
                  testID="zakat-liability-notes-input"
                />
              </Card>
            </>
          )}
        </>
      )}
    </Screen>
  );
}
