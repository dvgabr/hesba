import { useMemo, useState } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Alert, View } from 'react-native';

import {
  AppText,
  Card,
  IconButton,
  PrimaryButton,
  ProgressBar,
  Screen,
  ScreenHeader,
  SectionHeader,
  SegmentedControl,
  SkeletonList,
  StatePanel,
  type Segment,
} from '@/components/common';
import { DUE_CATEGORY_META, DUE_TYPE_META } from '@/constants/dues';
import { deleteDue } from '@/features/dues/repository';
import { useDues } from '@/features/dues/useDues';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import { friendlyError } from '@/services/errors';
import { COLORS } from '@/theme';
import type { Due, DueCategory } from '@/types';
import { usePreferencesStore } from '@/store/preferences';
import { useSessionStore } from '@/store/session';
import { formatDate } from '@/utils/dates';
import {
  dueSummary,
  duesTotals,
  groupDuesByPerson,
  matchesDueFilters,
  type DueCategoryFilter,
  type DueDateFilter,
  type DueFilters,
  type DueStatus,
  type DueStatusFilter,
  type DueTypeFilter,
} from '@/utils/dues';
import { formatMoney } from '@/utils/money';

function signedMoney(minor: number, currency: 'EGP' | 'USD' | 'SAR'): string {
  if (minor === 0) return formatMoney(0, currency);
  return `${minor > 0 ? '+' : '-'}${formatMoney(Math.abs(minor), currency)}`;
}

export default function DuesScreen() {
  const t = useStrings();
  const { palette } = useAppTheme();
  const currency = usePreferencesStore((state) => state.currency);
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const { dues, loading } = useDues(householdId);

  const [type, setType] = useState<DueTypeFilter>('all');
  const [status, setStatus] = useState<DueStatusFilter>('all');
  const [category, setCategory] = useState<DueCategoryFilter>('all');
  const [date, setDate] = useState<DueDateFilter>('all');

  const totals = useMemo(() => duesTotals(dues), [dues]);
  const people = useMemo(() => groupDuesByPerson(dues), [dues]);
  const filters: DueFilters = useMemo(
    () => ({ type, category, status, date }),
    [type, category, status, date],
  );
  const filtered = useMemo(
    () => dues.filter((due) => matchesDueFilters(due, filters)),
    [dues, filters],
  );

  const statusLabel = (value: DueStatus) =>
    value === 'paid'
      ? t.dueStatusPaid
      : value === 'partial'
        ? t.dueStatusPartial
        : t.dueStatusUnpaid;

  const categoryLabel = (value: DueCategory) =>
    value === 'debt'
      ? t.dueCategoryDebt
      : value === 'installment'
        ? t.dueCategoryInstallment
        : t.dueCategoryOther;

  const typeLabel = (due: Due) => (due.type === 'payable' ? t.payable : t.receivable);

  const openDue = (due?: Due) => {
    router.push(
      due ? { pathname: '/dues/[id]', params: { id: due.id } } : { pathname: '/dues/form' },
    );
  };

  const remove = async (due: Due) => {
    try {
      await deleteDue(due.id);
    } catch (error) {
      Alert.alert(t.deleteDue, friendlyError(error, t.somethingWrong));
    }
  };

  const confirmDelete = (due: Due) => {
    Alert.alert(t.confirmDeleteDue, due.person, [
      { text: t.cancel, style: 'cancel' },
      { text: t.deleteDue, style: 'destructive', onPress: () => void remove(due) },
    ]);
  };

  const typeOptions: Segment<DueTypeFilter>[] = [
    { value: 'all', label: t.all },
    { value: 'payable', label: t.payable, color: COLORS.red },
    { value: 'receivable', label: t.receivable, color: COLORS.emerald },
  ];
  const statusOptions: Segment<DueStatusFilter>[] = [
    { value: 'all', label: t.all },
    { value: 'unpaid', label: t.dueStatusUnpaid },
    { value: 'partial', label: t.dueStatusPartial },
    { value: 'paid', label: t.dueStatusPaid },
    { value: 'overdue', label: t.dueStatusOverdue, color: palette.danger },
  ];
  const categoryOptions: Segment<DueCategoryFilter>[] = [
    { value: 'all', label: t.all },
    { value: 'debt', label: t.dueCategoryDebt, color: COLORS.blue },
    { value: 'installment', label: t.dueCategoryInstallment, color: COLORS.amber },
    { value: 'other', label: t.dueCategoryOther, color: COLORS.blueGray },
  ];
  const dateOptions: Segment<DueDateFilter>[] = [
    { value: 'all', label: t.all },
    { value: 'overdue', label: t.dueStatusOverdue, color: palette.danger },
    { value: 'week', label: t.dateFilterWeek, color: COLORS.amber },
  ];

  return (
    <Screen testID="dues-screen">
      <ScreenHeader
        title={t.dues}
        subtitle={t.duesSubtitle}
        eyebrow={t.overview}
        showMenu
        action={
          <PrimaryButton
            label={t.addDue}
            icon="add"
            size="sm"
            onPress={() => openDue()}
            testID="add-due-button"
          />
        }
      />

      <Card className="mb-4" tint={COLORS.blue}>
        <View className="flex-row gap-2">
          <View
            className="min-w-0 flex-1 rounded-xl px-3 py-2.5"
            style={{ backgroundColor: `${COLORS.red}12` }}
          >
            <View className="flex-row items-center gap-1">
              <Ionicons name="arrow-up-circle-outline" size={13} color={COLORS.red} />
              <AppText variant="caption" muted className="text-[10px]">
                {t.payable}
              </AppText>
            </View>
            <AppText
              variant="heading"
              className="mt-1 text-[16px]"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.65}
              style={{ color: COLORS.red }}
            >
              {formatMoney(totals.payableOutstandingMinor, currency)}
            </AppText>
            <AppText variant="caption" muted className="text-[10px]" numberOfLines={1}>
              {`${t.totalDue}: ${formatMoney(totals.payableTotalMinor, currency)}`}
            </AppText>
          </View>
          <View
            className="min-w-0 flex-1 rounded-xl px-3 py-2.5"
            style={{ backgroundColor: `${COLORS.emerald}12` }}
          >
            <View className="flex-row items-center gap-1">
              <Ionicons name="arrow-down-circle-outline" size={13} color={COLORS.emerald} />
              <AppText variant="caption" muted className="text-[10px]">
                {t.receivable}
              </AppText>
            </View>
            <AppText
              variant="heading"
              className="mt-1 text-[16px]"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.65}
              style={{ color: COLORS.emerald }}
            >
              {formatMoney(totals.receivableOutstandingMinor, currency)}
            </AppText>
            <AppText variant="caption" muted className="text-[10px]" numberOfLines={1}>
              {`${t.totalDue}: ${formatMoney(totals.receivableTotalMinor, currency)}`}
            </AppText>
          </View>
        </View>

        <View className="mt-3 flex-row items-center justify-between gap-3">
          <View className="min-w-0 flex-1">
            <AppText variant="caption" muted className="text-[11px]">
              {t.netBalance}
            </AppText>
            <AppText
              variant="caption" muted className="text-[10px]">
              {`${totals.openCount} ${t.dueRecords} · ${totals.overdueCount} ${t.dueStatusOverdue}`}
            </AppText>
          </View>
          <AppText
            variant="heading"
            className="text-[16px]"
            style={{
              color:
                totals.netMinor > 0
                  ? COLORS.emerald
                  : totals.netMinor < 0
                    ? COLORS.red
                    : palette.textMuted,
            }}
          >
            {signedMoney(totals.netMinor, currency)}
          </AppText>
        </View>
      </Card>

      {people.length > 0 ? (
        <>
          <SectionHeader
            title={t.balancesByPerson}
            icon="people-outline"
            tint={COLORS.indigo}
            className="mb-3"
          />
          <Card padded={false} className="mb-5" tint={COLORS.indigo}>
            {people.map((person, index) => (
              <View
                key={person.person}
                className="flex-row items-center gap-3 px-4 py-3"
                style={
                  index > 0
                    ? { borderTopWidth: 1, borderTopColor: palette.border }
                    : undefined
                }
              >
                <View
                  className="h-8 w-8 items-center justify-center rounded-full"
                  style={{ backgroundColor: `${COLORS.indigo}16` }}
                >
                  <Ionicons name="person-outline" size={14} color={COLORS.indigo} />
                </View>
                <View className="min-w-0 flex-1">
                  <AppText variant="caption" className="font-medium" numberOfLines={1}>
                    {person.person}
                  </AppText>
                  <AppText variant="caption" muted className="text-[10px]" numberOfLines={1}>
                    {[
                      person.payableOutstandingMinor > 0
                        ? `${t.payable}: ${formatMoney(person.payableOutstandingMinor, currency)}`
                        : null,
                      person.receivableOutstandingMinor > 0
                        ? `${t.receivable}: ${formatMoney(person.receivableOutstandingMinor, currency)}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || t.settled}
                  </AppText>
                </View>
                <AppText
                  variant="caption"
                  className="shrink-0 font-semibold"
                  style={{
                    color:
                      person.netMinor > 0
                        ? COLORS.emerald
                        : person.netMinor < 0
                          ? COLORS.red
                          : palette.textMuted,
                  }}
                >
                  {signedMoney(person.netMinor, currency)}
                </AppText>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <SectionHeader
        title={t.dueRecords}
        icon="receipt-outline"
        tint={COLORS.blue}
        actionLabel={t.addDue}
        onAction={() => openDue()}
        className="mb-3"
      />

      <SectionHeader title={t.dueType} className="mb-2" />
      <SegmentedControl value={type} options={typeOptions} onChange={setType} className="mb-3" />
      <SectionHeader title={t.filterStatus} className="mb-2" />
      <SegmentedControl
        value={status}
        options={statusOptions}
        onChange={setStatus}
        className="mb-3"
        testID="due-status-filter"
      />
      <SectionHeader title={t.dueCategory} className="mb-2" />
      <SegmentedControl
        value={category}
        options={categoryOptions}
        onChange={setCategory}
        className="mb-3"
      />
      <SectionHeader title={t.filterDate} className="mb-2" />
      <SegmentedControl value={date} options={dateOptions} onChange={setDate} className="mb-4" />

      {loading ? (
        <SkeletonList count={4} />
      ) : dues.length === 0 ? (
        <StatePanel
          kind="empty"
          icon="receipt-outline"
          title={t.noDues}
          message={t.noDuesHint}
          actionLabel={t.addDue}
          onAction={() => openDue()}
        />
      ) : filtered.length === 0 ? (
        <StatePanel kind="empty" title={t.noDuesInFilter} message={t.duesSubtitle} />
      ) : (
        <View>
          {filtered.map((due) => {
            const summary = dueSummary(due);
            const typeMeta = DUE_TYPE_META[due.type];
            const categoryMeta = DUE_CATEGORY_META[due.category];
            const statusText = summary.isOverdue
              ? t.dueStatusOverdue
              : statusLabel(summary.status);
            const statusColor = summary.isOverdue
              ? palette.danger
              : summary.status === 'paid'
                ? palette.success
                : summary.status === 'partial'
                  ? palette.warning
                  : palette.textMuted;
            return (
              <Card
                key={due.id}
                className="mb-2.5"
                tint={typeMeta.color}
                onPress={() => openDue(due)}
                testID={`due-${due.id}`}
              >
                <View className="flex-row items-center gap-3">
                  <View
                    className="h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: `${typeMeta.color}1A` }}
                  >
                    <Ionicons name={typeMeta.icon} size={20} color={typeMeta.color} />
                  </View>
                  <View className="min-w-0 flex-1">
                    <AppText variant="caption" className="font-semibold" numberOfLines={1}>
                      {due.person}
                    </AppText>
                    <AppText variant="caption" muted className="text-[11px]" numberOfLines={1}>
                      {due.description || categoryLabel(due.category)}
                    </AppText>
                    <AppText variant="caption" muted className="text-[10px]" numberOfLines={1}>
                      {due.dueDate
                        ? formatDate(new Date(`${due.dueDate}T12:00:00`).getTime())
                        : typeLabel(due)}
                    </AppText>
                  </View>
                  <View className="shrink-0 items-end">
                    <AppText variant="heading" className="text-[15px]">
                      {formatMoney(due.amountMinor, currency)}
                    </AppText>
                    <View
                      className="mt-1 rounded-full px-2 py-0.5"
                      style={{ backgroundColor: `${statusColor}16` }}
                    >
                      <AppText
                        variant="caption"
                        className="text-[10px] font-semibold"
                        style={{ color: statusColor }}
                      >
                        {statusText}
                      </AppText>
                    </View>
                  </View>
                </View>

                <View className="mt-3">
                  <ProgressBar
                    value={summary.paidMinor}
                    max={Math.max(1, due.amountMinor)}
                    color={typeMeta.color}
                  />
                  <View className="mt-1.5 flex-row items-center justify-between gap-2">
                    <AppText variant="caption" muted className="text-[10px]">
                      {`${t.paidAmount}: ${formatMoney(summary.paidMinor, currency)}`}
                    </AppText>
                    <AppText
                      variant="caption"
                      className="text-[10px] font-semibold"
                      style={{ color: summary.remainingMinor > 0 ? palette.text : palette.success }}
                    >
                      {`${t.remaining}: ${formatMoney(summary.remainingMinor, currency)}`}
                    </AppText>
                  </View>
                </View>

                <View
                  className="mt-2 flex-row items-center justify-end gap-1 border-t pt-2"
                  style={{ borderTopColor: palette.border }}
                >
                  <IconButton
                    icon={categoryMeta.icon}
                    label={categoryLabel(due.category)}
                    size="sm"
                    filled={false}
                    onPress={() => openDue(due)}
                  />
                  <IconButton
                    icon="pencil-outline"
                    label={t.editDue}
                    size="sm"
                    onPress={() => openDue(due)}
                    testID={`edit-due-${due.id}`}
                  />
                  <IconButton
                    icon="trash-outline"
                    label={t.deleteDue}
                    tone="danger"
                    size="sm"
                    onPress={() => confirmDelete(due)}
                    testID={`delete-due-${due.id}`}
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
