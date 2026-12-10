import { useMemo } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { AppText, Card, IconBadge, SectionHeader, StatePanel } from '@/components/common';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import { COLORS } from '@/theme';
import { usePreferencesStore } from '@/store/preferences';
import type { Due } from '@/types';
import { formatDate, isoDateToTimestamp } from '@/utils/dates';
import { payableOutstandingMinor, upcomingPayables } from '@/utils/dues';
import { MASKED_AMOUNT, formatMoney } from '@/utils/money';

/**
 * Money the household still owes, nearest deadline first.
 *
 * Only payables are shown: a "what is coming up" card that mixed money in and
 * money out would be misread as a payment plan. The card disappears entirely
 * when nothing is open, so a household that does not use dues never sees it.
 */
export function HomeDuesWidget({
  dues,
  loading = false,
  onOpenDue,
  onViewAll,
}: {
  dues: readonly Due[];
  loading?: boolean;
  onOpenDue: (due: Due) => void;
  onViewAll: () => void;
}) {
  const t = useStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const currency = usePreferencesStore((state) => state.currency);
  const hideAmounts = usePreferencesStore((state) => state.hideAmounts);

  const rows = useMemo(() => upcomingPayables(dues), [dues]);
  const outstandingMinor = useMemo(() => payableOutstandingMinor(dues), [dues]);

  if (!loading && rows.length === 0) return null;

  return (
    <>
      <SectionHeader
        title={t.upcomingPayments}
        icon="calendar-outline"
        tint={COLORS.amber}
        actionLabel={t.viewAll}
        onAction={onViewAll}
        className="mb-3"
      />
      <Card padded={false} className="mb-6" tint={COLORS.amber}>
        {loading ? (
          <View className="px-4 py-3">
            <StatePanel kind="loading" title={t.loading} />
          </View>
        ) : (
          <>
            <View className="flex-row items-center justify-between gap-3 border-b px-4 py-3" style={{ borderBottomColor: palette.border }}>
              <View className="flex-row items-center gap-2">
                <IconBadge icon="wallet-outline" color={COLORS.amber} size="sm" />
                <AppText variant="caption" muted>
                  {t.outstanding}
                </AppText>
              </View>
              <AppText variant="body" className="font-semibold" numberOfLines={1}>
                {hideAmounts ? MASKED_AMOUNT : formatMoney(outstandingMinor, currency)}
              </AppText>
            </View>

            {rows.map(({ due, summary }, index) => {
              const accent = summary.isOverdue ? palette.danger : COLORS.amber;
              const date = due.dueDate ? formatDate(isoDateToTimestamp(due.dueDate), language) : t.notSet;
              return (
                <Pressable
                  key={due.id}
                  accessibilityRole="button"
                  accessibilityLabel={due.person}
                  onPress={() => onOpenDue(due)}
                  testID={`home-due-${due.id}`}
                  className="flex-row items-center gap-3 px-4 py-3 active:opacity-70"
                  style={index > 0 ? { borderTopWidth: 1, borderTopColor: palette.border } : undefined}
                >
                  <View
                    className="h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: `${accent}1A` }}
                  >
                    <Ionicons
                      name={summary.isOverdue ? 'alert-circle-outline' : 'time-outline'}
                      size={18}
                      color={accent}
                    />
                  </View>
                  <View className="min-w-0 flex-1">
                    <AppText variant="caption" className="font-medium" numberOfLines={1}>
                      {due.person}
                    </AppText>
                    <AppText
                      variant="caption"
                      muted={!summary.isOverdue}
                      className="text-[11px]"
                      numberOfLines={1}
                      style={summary.isOverdue ? { color: palette.danger } : undefined}
                    >
                      {summary.isOverdue ? `${date} · ${t.dueStatusOverdue}` : date}
                    </AppText>
                  </View>
                  <AppText variant="caption" className="shrink-0 font-semibold" numberOfLines={1}>
                    {hideAmounts ? MASKED_AMOUNT : formatMoney(summary.remainingMinor, currency)}
                  </AppText>
                </Pressable>
              );
            })}
          </>
        )}
      </Card>
    </>
  );
}
