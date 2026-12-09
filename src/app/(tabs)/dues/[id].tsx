import { useMemo, useState } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { Alert, View } from 'react-native';

import {
  AppText,
  BackToHomeButton,
  Card,
  DetailRow,
  IconButton,
  PrimaryButton,
  ProgressBar,
  Screen,
  ScreenHeader,
  SectionHeader,
  SkeletonList,
  StatePanel,
  TextField,
} from '@/components/common';
import { DUE_TYPE_META } from '@/constants/dues';
import {
  deleteDue,
  deleteDuePayment,
  recordDuePayment,
} from '@/features/dues/repository';
import { useDues } from '@/features/dues/useDues';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import { friendlyError } from '@/services/errors';
import { COLORS } from '@/theme';
import type { Due, DueCategory, DuePayment } from '@/types';
import { usePreferencesStore } from '@/store/preferences';
import { useSessionStore } from '@/store/session';
import { formatDate } from '@/utils/dates';
import { dueSummary, type DueStatus } from '@/utils/dues';
import { formatMoney, fromMinor, toMinor } from '@/utils/money';
import { goBackTo } from '@/utils/navigation';
import { paramValue } from '@/utils/params';

function todayIso(): string {
  const value = new Date();
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(
    value.getDate(),
  ).padStart(2, '0')}`;
}

function detailDate(value: string | undefined): string {
  if (!value) return '—';
  const timestamp = new Date(`${value}T12:00:00`).getTime();
  return Number.isFinite(timestamp) ? formatDate(timestamp) : value;
}

export default function DueDetailsScreen() {
  const t = useStrings();
  const { palette } = useAppTheme();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = paramValue(params.id);
  const currency = usePreferencesStore((state) => state.currency);
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const uid = useSessionStore((state) => state.session?.uid ?? '');
  const { dues, loading } = useDues(householdId);
  const due = useMemo(() => (id ? dues.find((row) => row.id === id) : undefined), [dues, id]);

  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(todayIso);
  const [paymentNote, setPaymentNote] = useState('');
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const categoryLabel = (value: DueCategory) =>
    value === 'debt'
      ? t.dueCategoryDebt
      : value === 'installment'
        ? t.dueCategoryInstallment
        : t.dueCategoryOther;

  const statusLabel = (value: DueStatus) =>
    value === 'paid'
      ? t.dueStatusPaid
      : value === 'partial'
        ? t.dueStatusPartial
        : t.dueStatusUnpaid;

  const openPayment = (amountMinor?: number) => {
    setPaymentError(null);
    setPaymentAmount(amountMinor ? fromMinor(amountMinor).toFixed(2) : '');
    setPaymentDate(todayIso());
    setPaymentNote('');
    setPaymentOpen(true);
  };

  const submitPayment = async (target: Due) => {
    const summary = dueSummary(target);
    if (!uid) {
      setPaymentError(t.setupRequired);
      return;
    }
    if (!/^\d+(?:\.\d{1,2})?$/.test(paymentAmount.trim())) {
      setPaymentError(t.saveError);
      return;
    }
    let amountMinor = 0;
    try {
      amountMinor = toMinor(paymentAmount);
    } catch {
      setPaymentError(t.saveError);
      return;
    }
    if (amountMinor <= 0 || amountMinor > summary.remainingMinor) {
      setPaymentError(t.saveError);
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(paymentDate.trim())) {
      setPaymentError(t.saveError);
      return;
    }
    const paidAt = new Date(`${paymentDate}T12:00:00`).getTime();
    if (!Number.isFinite(paidAt)) {
      setPaymentError(t.saveError);
      return;
    }

    setSubmitting(true);
    setPaymentError(null);
    try {
      await recordDuePayment(uid, target.id, {
        amountMinor,
        paidAt,
        note: paymentNote.trim() || undefined,
      });
      setPaymentOpen(false);
      setPaymentAmount('');
      setPaymentNote('');
    } catch (error) {
      setPaymentError(friendlyError(error, t.saveError, t.errors));
    } finally {
      setSubmitting(false);
    }
  };

  const removePayment = async (target: Due, payment: DuePayment) => {
    if (!uid) return;
    try {
      await deleteDuePayment(uid, target.id, payment.id);
    } catch (error) {
      Alert.alert(t.deletePayment, friendlyError(error, t.somethingWrong, t.errors));
    }
  };

  const confirmDeletePayment = (target: Due, payment: DuePayment) => {
    Alert.alert(t.deletePayment, `${formatMoney(payment.amountMinor, currency)} · ${formatDate(payment.paidAt)}`, [
      { text: t.cancel, style: 'cancel' },
      { text: t.deletePayment, style: 'destructive', onPress: () => void removePayment(target, payment) },
    ]);
  };

  const removeDue = async (target: Due) => {
    try {
      await deleteDue(target.id);
      goBackTo('/(tabs)/dues');
    } catch (error) {
      Alert.alert(t.deleteDue, friendlyError(error, t.somethingWrong, t.errors));
    }
  };

  const confirmDeleteDue = (target: Due) => {
    Alert.alert(t.confirmDeleteDue, target.person, [
      { text: t.cancel, style: 'cancel' },
      { text: t.deleteDue, style: 'destructive', onPress: () => void removeDue(target) },
    ]);
  };

  if (!id) {
    return (
      <Screen>
        <BackToHomeButton returnTo="/(tabs)/dues" />
        <StatePanel kind="error" title={t.somethingWrong} message={t.setupRequired} />
      </Screen>
    );
  }
  if (loading) {
    return (
      <Screen>
        <BackToHomeButton returnTo="/(tabs)/dues" />
        <SkeletonList count={4} />
      </Screen>
    );
  }
  if (!due) {
    return (
      <Screen>
        <BackToHomeButton returnTo="/(tabs)/dues" />
        <StatePanel kind="error" title={t.somethingWrong} message={t.noDues} />
      </Screen>
    );
  }

  const summary = dueSummary(due);
  const typeMeta = DUE_TYPE_META[due.type];
  const statusText = summary.isOverdue ? t.dueStatusOverdue : statusLabel(summary.status);
  const statusColor = summary.isOverdue
    ? palette.danger
    : summary.status === 'paid'
      ? palette.success
      : summary.status === 'partial'
        ? palette.warning
        : palette.textMuted;
  const payments = [...due.payments].sort((a, b) => b.paidAt - a.paidAt);

  return (
    <Screen testID="due-details-screen">
      <BackToHomeButton returnTo="/(tabs)/dues" />
      <ScreenHeader
        title={due.person}
        subtitle={due.description || categoryLabel(due.category)}
        eyebrow={due.type === 'payable' ? t.payable : t.receivable}
        action={
          <PrimaryButton
            label={t.edit}
            icon="pencil-outline"
            size="sm"
            variant="secondary"
            onPress={() => router.push({ pathname: '/dues/form', params: { id: due.id } })}
            testID="edit-due-button"
          />
        }
      />

      <Card className="mb-4" tint={typeMeta.color}>
        <View className="flex-row items-center gap-3">
          <View
            className="h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
            style={{ backgroundColor: `${typeMeta.color}1A` }}
          >
            <Ionicons name={typeMeta.icon} size={24} color={typeMeta.color} />
          </View>
          <View className="min-w-0 flex-1">
            <AppText variant="caption" muted className="text-[11px]">
              {due.type === 'payable' ? t.payable : t.receivable}
            </AppText>
            <AppText
              variant="title"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
            >
              {formatMoney(due.amountMinor, currency)}
            </AppText>
          </View>
          <View
            className="shrink-0 rounded-full px-2.5 py-1"
            style={{ backgroundColor: `${statusColor}16` }}
          >
            <AppText variant="caption" className="text-[11px] font-semibold" style={{ color: statusColor }}>
              {statusText}
            </AppText>
          </View>
        </View>

        <View className="mt-4">
          <ProgressBar
            value={summary.paidMinor}
            max={Math.max(1, due.amountMinor)}
            color={typeMeta.color}
            height={8}
          />
          <View className="mt-2 flex-row items-center justify-between gap-2">
            <AppText variant="caption" muted>
              {`${t.paidAmount}: ${formatMoney(summary.paidMinor, currency)}`}
            </AppText>
            <AppText variant="caption" className="font-semibold">
              {`${t.remaining}: ${formatMoney(summary.remainingMinor, currency)}`}
            </AppText>
          </View>
        </View>

        {summary.isOverdue ? (
          <AppText variant="caption" className="mt-2 text-[11px]" style={{ color: palette.danger }}>
            {t.dueOverdueHint}
          </AppText>
        ) : null}
      </Card>

      <Card className="mb-4">
        <DetailRow label={t.totalDue} value={formatMoney(due.amountMinor, currency)} />
        <View className="mt-2">
          <DetailRow label={t.paidAmount} value={formatMoney(summary.paidMinor, currency)} />
        </View>
        <View className="mt-2">
          <DetailRow label={t.remaining} value={formatMoney(summary.remainingMinor, currency)} emphasized />
        </View>
        <View className="mt-2">
          <DetailRow
            label={t.dueDate.replace(' (YYYY-MM-DD)', '')}
            value={detailDate(due.dueDate)}
          />
        </View>
        <View className="mt-2">
          <DetailRow label={t.dueCategory} value={categoryLabel(due.category)} />
        </View>
        {due.notes ? (
          <View className="mt-3 rounded-xl px-3 py-2.5" style={{ backgroundColor: palette.surfaceMuted }}>
            <AppText variant="caption" muted className="text-[10px]">
              {t.dueNotes}
            </AppText>
            <AppText variant="caption" className="mt-0.5">
              {due.notes}
            </AppText>
          </View>
        ) : null}
      </Card>

      {summary.remainingMinor > 0 ? (
        <PrimaryButton
          label={t.recordPayment}
          icon="cash-outline"
          onPress={() => openPayment()}
          testID="record-payment-button"
        />
      ) : (
        <View
          className="flex-row items-center justify-center gap-2 rounded-xl px-3 py-3"
          style={{ backgroundColor: `${palette.success}12` }}
        >
          <Ionicons name="checkmark-circle-outline" size={18} color={palette.success} />
          <AppText variant="caption" className="font-semibold" style={{ color: palette.success }}>
            {t.dueStatusPaid}
          </AppText>
        </View>
      )}

      {paymentOpen ? (
        <Card className="mt-4" tint={COLORS.emerald}>
          <View className="mb-3 flex-row items-center justify-between gap-2">
            <AppText variant="heading" className="text-[15px]">
              {t.recordPayment}
            </AppText>
            <IconButton
              icon="close-outline"
              label={t.cancel}
              size="sm"
              onPress={() => setPaymentOpen(false)}
            />
          </View>

          <TextField
            label={t.paymentAmount}
            value={paymentAmount}
            onChangeText={(value) => {
              setPaymentError(null);
              setPaymentAmount(value);
            }}
            keyboardType="decimal-pad"
            direction="ltr"
            icon="cash-outline"
            rightAccessory={
              <AppText variant="caption" muted>
                {currency}
              </AppText>
            }
            testID="payment-amount-input"
          />
          <View className="mb-1 flex-row justify-end">
            <PrimaryButton
              label={`${t.payRemaining}: ${formatMoney(summary.remainingMinor, currency)}`}
              variant="ghost"
              size="sm"
              onPress={() => {
                setPaymentError(null);
                setPaymentAmount(fromMinor(summary.remainingMinor).toFixed(2));
              }}
              testID="pay-remaining-button"
            />
          </View>

          <TextField
            label={t.paymentDate}
            value={paymentDate}
            onChangeText={(value) => {
              setPaymentError(null);
              setPaymentDate(value);
            }}
            placeholder="2026-12-31"
            keyboardType="numbers-and-punctuation"
            autoCapitalize="none"
            direction="ltr"
            icon="calendar-outline"
            testID="payment-date-input"
          />

          <TextField
            label={t.paymentNote}
            value={paymentNote}
            onChangeText={setPaymentNote}
            multiline
            containerClassName="mb-0"
            testID="payment-note-input"
          />

          {paymentError ? (
            <StatePanel
              kind="error"
              title={t.somethingWrong}
              message={paymentError}
              className="mt-3"
            />
          ) : null}

          <PrimaryButton
            label={t.save}
            icon="checkmark"
            className="mt-3"
            loading={submitting}
            onPress={() => void submitPayment(due)}
            testID="save-payment-button"
          />
        </Card>
      ) : null}

      <SectionHeader
        title={t.paymentHistory}
        icon="time-outline"
        tint={COLORS.teal}
        className="mb-3 mt-6"
      />
      {payments.length === 0 ? (
        <Card className="mb-4" tint={COLORS.teal}>
          <AppText variant="caption" muted>
            {t.noPayments}
          </AppText>
        </Card>
      ) : (
        <Card padded={false} className="mb-4" tint={COLORS.teal}>
          {payments.map((payment, index) => (
            <View
              key={payment.id}
              className="flex-row items-center gap-3 px-4 py-3"
              style={
                index > 0 ? { borderTopWidth: 1, borderTopColor: palette.border } : undefined
              }
            >
              <View
                className="h-8 w-8 items-center justify-center rounded-full"
                style={{ backgroundColor: `${COLORS.teal}14` }}
              >
                <Ionicons name="checkmark" size={14} color={COLORS.teal} />
              </View>
              <View className="min-w-0 flex-1">
                <AppText variant="caption" className="font-medium">
                  {formatMoney(payment.amountMinor, currency)}
                </AppText>
                <AppText variant="caption" muted className="text-[10px]">
                  {[formatDate(payment.paidAt), payment.note].filter(Boolean).join(' · ')}
                </AppText>
              </View>
              <IconButton
                icon="trash-outline"
                label={t.deletePayment}
                tone="danger"
                size="sm"
                onPress={() => confirmDeletePayment(due, payment)}
                testID={`delete-payment-${payment.id}`}
              />
            </View>
          ))}
        </Card>
      )}

      <PrimaryButton
        label={t.deleteDue}
        icon="trash-outline"
        variant="danger"
        onPress={() => confirmDeleteDue(due)}
        testID="delete-due-button"
      />
    </Screen>
  );
}
