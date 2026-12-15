import { useState } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { Alert } from '@/components/common/Alert';
import { useForm, useWatch } from 'react-hook-form';

import {
  AppText,
  BackToHomeButton,
  BottomSheet,
  Card,
  DatePicker,
  DetailRow,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SectionHeader,
  SegmentedControl,
  SkeletonList,
  StatePanel,
  TextField,
  type Segment,
} from '@/components/common';
import { ZAKAT_RECIPIENT_META } from '@/constants/zakat';
import { todayIso } from '@/features/zakat/calculations';
import {
  formatZakatDate,
  formatZakatHijri,
  paymentMethodLabel,
  recipientLabel,
} from '@/features/zakat/format';
import {
  paymentFormSchema,
  type PaymentFormInput,
  type PaymentFormValues,
} from '@/features/zakat/forms';
import { ZakatCycleCard, ZakatPaymentRow } from '@/features/zakat/components';
import {
  correctZakatCycle,
  deleteZakatPayment,
  recordZakatPayment,
  type ZakatPaymentInput,
} from '@/features/zakat/repository';
import { useZakatDashboard } from '@/features/zakat/useZakat';
import { useZakatStrings } from '@/features/zakat/useZakatStrings';
import { lifetimeZakatTotals } from '@/features/zakat/view';
import { useLanguage } from '@/hooks/useStrings';
import { useFieldError } from '@/hooks/useFieldError';
import { friendlyError, toAppError } from '@/services/errors';
import { useSessionStore } from '@/store/session';
import type {
  CurrencyCode,
  ZakatCycle,
  ZakatPayment,
  ZakatPaymentMethod,
  ZakatRecipientCategory,
} from '@/types';
import { formatMoney } from '@/utils/money';
import { paramValue } from '@/utils/params';

function paymentDefaults(cycleId: string): PaymentFormInput {
  return {
    cycleId,
    amount: '',
    paymentDate: todayIso(),
    recipientName: '',
    recipientCategory: '',
    paymentMethod: 'cash',
    notes: '',
    advance: false,
  };
}

/**
 * The payment editor mounts only while a cycle is selected, so its form always
 * starts from that cycle and no reset effect is needed.
 */
function ZakatPaymentSheet({
  cycle,
  currency,
  uid,
  onSaved,
  onClose,
}: {
  cycle: ZakatCycle;
  currency: CurrencyCode;
  uid: string;
  onSaved: () => void;
  onClose: () => void;
}) {
  const t = useZakatStrings();
  const fieldError = useFieldError();
  const language = useLanguage();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<PaymentFormInput, unknown, PaymentFormValues>({
    resolver: zodResolver(paymentFormSchema),
    defaultValues: paymentDefaults(cycle.id),
  });

  const amount = useWatch({ control: form.control, name: 'amount' }) ?? '';
  const paymentDate = useWatch({ control: form.control, name: 'paymentDate' }) ?? todayIso();
  const recipientName = useWatch({ control: form.control, name: 'recipientName' }) ?? '';
  const recipientCategory = useWatch({ control: form.control, name: 'recipientCategory' }) ?? '';
  const paymentMethod = useWatch({ control: form.control, name: 'paymentMethod' }) ?? 'cash';
  const notes = useWatch({ control: form.control, name: 'notes' }) ?? '';

  const methodOptions: Segment<ZakatPaymentMethod>[] = (
    ['cash', 'bank_transfer', 'mobile_wallet', 'other'] as const
  ).map((value) => ({ value, label: paymentMethodLabel(value, t) }));

  const categoryOptions: Segment<string>[] = [
    { value: '', label: t.optional },
    ...(Object.keys(ZAKAT_RECIPIENT_META) as ZakatRecipientCategory[]).map((value) => ({
      value,
      label: recipientLabel(value, language),
      color: ZAKAT_RECIPIENT_META[value].color,
      icon: ZAKAT_RECIPIENT_META[value].icon,
    })),
  ];

  const persist = async (values: PaymentFormValues, allowOverpayment: boolean) => {
    setError(null);
    const input: ZakatPaymentInput = {
      cycleId: values.cycleId,
      amountMinor: Math.round(values.amount * 100),
      paymentDate: values.paymentDate,
      recipientName: values.recipientName,
      recipientCategory: values.recipientCategory
        ? (values.recipientCategory as ZakatRecipientCategory)
        : undefined,
      paymentMethod: values.paymentMethod,
      notes: values.notes,
      advance: values.paymentDate < cycle.dueDate,
    };

    setSaving(true);
    try {
      await recordZakatPayment(uid, input, { allowOverpayment });
      onSaved();
      Alert.alert(t.payments, t.paymentRecorded);
    } catch (cause) {
      const appError = toAppError(cause);
      if (appError.code === 'zakat/overpayment' && !allowOverpayment) {
        Alert.alert(t.overpaymentTitle, t.overpaymentBody, [
          { text: t.cancel, style: 'cancel' },
          { text: t.recordAnyway, onPress: () => void persist(values, true) },
        ]);
      } else {
        setError(friendlyError(cause, t.somethingWrong));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      visible
      title={t.recordPayment}
      subtitle={`${formatZakatHijri(
        cycle.hijriYear,
        cycle.hijriMonth,
        cycle.hijriDay,
        language,
      )} · ${t.remaining}: ${formatMoney(cycle.remainingMinor, currency)}`}
      onClose={onClose}
      testID="zakat-payment-sheet"
      action={
        <PrimaryButton
          label={t.save}
          icon="checkmark"
          loading={saving}
          onPress={form.handleSubmit(
            (values) => persist(values, false),
            () => setError(t.fixFields),
          )}
          testID="save-zakat-payment-button"
        />
      }
    >
      <TextField
        label={`${t.paymentAmount} (${currency})`}
        value={amount}
        onChangeText={(value) => form.setValue('amount', value)}
        onBlur={() => void form.trigger('amount')}
        error={fieldError(form.formState.errors.amount?.message)}
        keyboardType="decimal-pad"
        direction="ltr"
        rightAccessory={<AppText variant="caption" muted>{currency}</AppText>}
        testID="zakat-payment-amount-input"
      />
      <DatePicker
        label={t.paymentDate}
        value={paymentDate}
        onChange={(next) => {
          form.setValue('paymentDate', next);
          void form.trigger('paymentDate');
        }}
        error={fieldError(form.formState.errors.paymentDate?.message)}
        testID="zakat-payment-date"
      />

      <AppText variant="caption" className="mb-2 font-medium">
        {t.paymentMethod}
      </AppText>
      <SegmentedControl
        value={paymentMethod}
        options={methodOptions}
        onChange={(value: ZakatPaymentMethod) => form.setValue('paymentMethod', value)}
        className="mb-4"
        scrollable={false}
        testID="zakat-payment-method-picker"
      />

      <AppText variant="caption" className="mb-2 font-medium">
        {t.recipientCategory}
      </AppText>
      <SegmentedControl
        value={recipientCategory}
        options={categoryOptions}
        onChange={(value: string) =>
          form.setValue('recipientCategory', value as ZakatRecipientCategory | '')
        }
        className="mb-4"
        testID="zakat-recipient-category-picker"
      />

      <TextField
        label={`${t.recipientName} (${t.optional})`}
        value={recipientName}
        onChangeText={(value) => form.setValue('recipientName', value)}
        hint={t.recipientNameHint}
        icon="person-outline"
        testID="zakat-recipient-name-input"
      />
      <TextField
        label={`${t.paymentNotes} (${t.optional})`}
        value={notes}
        onChangeText={(value) => form.setValue('notes', value)}
        multiline
        containerClassName="mb-0"
        testID="zakat-payment-notes-input"
      />

      {error ? (
        <StatePanel
          kind="error"
          title={t.somethingWrong}
          message={error}
          className="mt-3"
        />
      ) : null}
    </BottomSheet>
  );
}

export default function ZakatHistoryScreen() {
  const t = useZakatStrings();
  const language = useLanguage();
  const uid = useSessionStore((state) => state.session.uid);
  const params = useLocalSearchParams<{ pay?: string | string[] }>();
  const { dashboard, loading } = useZakatDashboard();
  const currency = dashboard.profile.currency;

  const [expandedId, setExpandedId] = useState<string | undefined>();
  const [payCycleId, setPayCycleId] = useState<string | undefined>();
  const [dismissedParam, setDismissedParam] = useState<string | null>(null);

  const requestedPay = paramValue(params.pay);
  const paramCycleId =
    requestedPay &&
    requestedPay !== dismissedParam &&
    dashboard.cycles.some((cycle) => cycle.id === requestedPay)
      ? requestedPay
      : undefined;
  const activePayId = payCycleId ?? paramCycleId;
  const payCycle = activePayId
    ? dashboard.cycles.find((cycle) => cycle.id === activePayId)
    : undefined;

  const closePayment = () => {
    setPayCycleId(undefined);
    if (requestedPay) setDismissedParam(requestedPay);
  };

  const removePayment = (payment: ZakatPayment) => {
    Alert.alert(t.delete, t.confirmDeletePayment, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.delete,
        style: 'destructive',
        onPress: () => {
          void deleteZakatPayment(uid, payment.id).catch((cause) =>
            Alert.alert(t.somethingWrong, friendlyError(cause, t.somethingWrong)),
          );
        },
      },
    ]);
  };

  const correct = (cycle: ZakatCycle) => {
    Alert.alert(t.correctCycle, t.confirmCorrectCycle, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.correctCycle,
        onPress: () => {
          void correctZakatCycle(uid, cycle.id)
            .then((newId) => {
              setExpandedId(newId);
              Alert.alert(t.cycles, t.cycleCorrected);
            })
            .catch((cause) =>
              Alert.alert(t.somethingWrong, friendlyError(cause, t.somethingWrong)),
            );
        },
      },
    ]);
  };

  const lifetime = lifetimeZakatTotals(dashboard.cycles);
  const cycles = dashboard.cycles;

  return (
    <Screen testID="zakat-history-screen">
      <BackToHomeButton returnTo="/(tabs)/zakat" />
      <ScreenHeader title={t.viewHistory} subtitle={t.cyclesSubtitle} eyebrow={t.zakat} />

      {loading ? (
        <SkeletonList count={4} />
      ) : cycles.length === 0 ? (
        <StatePanel
          kind="empty"
          icon="time-outline"
          title={t.noCycles}
          message={t.noCyclesHint}
          actionLabel={t.confirmCycle}
          onAction={() => router.replace('/(tabs)/zakat')}
        />
      ) : (
        <>
          <Card className="mb-4">
            <AppText variant="caption" muted className="mb-2 font-semibold">
              {t.lifetime}
            </AppText>
            <View className="gap-2">
              <DetailRow label={t.lifetimeDue} value={formatMoney(lifetime.dueMinor, currency)} />
              <DetailRow label={t.lifetimePaid} value={formatMoney(lifetime.paidMinor, currency)} />
              <DetailRow
                label={t.remaining}
                value={formatMoney(lifetime.remainingMinor, currency)}
                emphasized
              />
            </View>
            <AppText variant="caption" muted className="mt-2 text-[11px]">
              {`${lifetime.cycleCount} · ${t.cycles}`}
            </AppText>
          </Card>

          <SectionHeader title={t.cycles} icon="time-outline" />
          {cycles.map((cycle) => {
            const expanded = expandedId === cycle.id;
            const payments = dashboard.payments.filter((payment) => payment.cycleId === cycle.id);
            const active = cycle.archivedAt === undefined;
            return (
              <View key={cycle.id} className="mb-3">
                <ZakatCycleCard
                  cycle={cycle}
                  currency={currency}
                  onPress={() => setExpandedId(expanded ? undefined : cycle.id)}
                />
                {expanded ? (
                  <Card variant="muted" className="mb-1">
                    <View className="gap-2">
                      <DetailRow
                        label={t.hijriDate}
                        value={formatZakatHijri(
                          cycle.hijriYear,
                          cycle.hijriMonth,
                          cycle.hijriDay,
                          language,
                        )}
                      />
                      <DetailRow
                        label={t.startDate}
                        value={formatZakatDate(cycle.startDate, language)}
                      />
                      <DetailRow
                        label={t.dueDate}
                        value={formatZakatDate(cycle.dueDate, language)}
                      />
                      <DetailRow
                        label={t.nisabAtTime}
                        value={formatMoney(cycle.nisabValueMinor, currency)}
                      />
                      <DetailRow
                        label={t.eligibleWealth}
                        value={formatMoney(cycle.eligibleAssetsMinor, currency)}
                      />
                      <DetailRow
                        label={t.netWealth}
                        value={formatMoney(cycle.netZakatableWealthMinor, currency)}
                      />
                      <DetailRow
                        label={t.alreadyPaid}
                        value={formatMoney(cycle.totalPaidMinor, currency)}
                      />
                      <DetailRow
                        label={t.remaining}
                        value={formatMoney(cycle.remainingMinor, currency)}
                        emphasized
                      />
                    </View>

                    <AppText variant="caption" muted className="mt-3 text-[11px]">
                      {t.immutableNote}
                    </AppText>

                    <View className="mt-3">
                      <AppText variant="caption" className="mb-2 font-semibold">
                        {t.paymentHistory}
                      </AppText>
                      {payments.length > 0 ? (
                        payments.map((payment) => (
                          <ZakatPaymentRow
                            key={payment.id}
                            payment={payment}
                            currency={currency}
                            onDelete={() => removePayment(payment)}
                          />
                        ))
                      ) : (
                        <AppText variant="caption" muted className="text-[11px]">
                          {t.noPaymentsInCycle}
                        </AppText>
                      )}
                    </View>

                    {active ? (
                      <View className="mt-3 flex-row gap-2">
                        {cycle.remainingMinor > 0 ? (
                          <View className="flex-1">
                            <PrimaryButton
                              label={t.recordPayment}
                              icon="cash-outline"
                              size="sm"
                              onPress={() => setPayCycleId(cycle.id)}
                              testID={`zakat-pay-cycle-${cycle.id}`}
                            />
                          </View>
                        ) : null}
                        <View className="flex-1">
                          <PrimaryButton
                            label={t.correctCycle}
                            variant="secondary"
                            size="sm"
                            onPress={() => correct(cycle)}
                            testID={`zakat-correct-cycle-${cycle.id}`}
                          />
                        </View>
                      </View>
                    ) : null}
                  </Card>
                ) : null}
              </View>
            );
          })}

          <AppText variant="caption" muted className="mb-4 px-1 text-[11px]">
            {t.recipientsHint}
          </AppText>
        </>
      )}

      {payCycle ? (
        <ZakatPaymentSheet
          key={payCycle.id}
          cycle={payCycle}
          currency={currency}
          uid={uid}
          onSaved={() => {
            setExpandedId(payCycle.id);
            closePayment();
          }}
          onClose={closePayment}
        />
      ) : null}
    </Screen>
  );
}
