import { memo } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import { AppText, Card, IconBadge, ProgressBar } from '@/components/common';
import { StatusChip } from './StatusChip';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import { COLORS } from '@/theme';
import type { ShoppingList } from '@/types';
import { ratioLabel } from '@/utils/bidi';
import { formatDate } from '@/utils/dates';
import { MASKED_AMOUNT, formatMoney } from '@/utils/money';
import { usePreferencesStore } from '@/store/preferences';

/** Stable per-list accent so neighbouring lists are visually distinguishable. */
const LIST_TINTS = [
  COLORS.teal,
  COLORS.indigo,
  COLORS.orange,
  COLORS.blue,
  COLORS.purple,
  COLORS.emerald,
];

function tintForList(id: string): string {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 31 + id.charCodeAt(index)) % 997;
  }
  return LIST_TINTS[hash % LIST_TINTS.length]!;
}

export const ShoppingListCard = memo(function ShoppingListCard({
  list,
  onPress,
}: {
  list: ShoppingList;
  /** Receives the list so callers can pass one stable callback for every row. */
  onPress: (list: ShoppingList) => void;
}) {
  const t = useStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const currency = usePreferencesStore((state) => state.currency);
  const hideAmounts = usePreferencesStore((state) => state.hideAmounts);
  const totalMinor = list.actualTotalMinor || list.estimatedTotalMinor;
  const ratio = list.itemCount > 0 ? list.purchasedCount / list.itemCount : 0;
  const completed = list.purchasedCount >= list.itemCount && list.itemCount > 0;
  const remaining = Math.max(0, list.itemCount - list.purchasedCount);
  const tint =
    list.status === 'completed'
      ? palette.success
      : list.status === 'archived'
        ? palette.textMuted
        : tintForList(list.id);
  const dateLine = list.shoppingDate
    ? `${t.shoppingOn}: ${list.shoppingDate}`
    : formatDate(list.createdAt);

  return (
    <Card onPress={() => onPress(list)} testID={`shopping-list-${list.id}`} className="mb-3" tint={tint}>
      <View className="flex-row items-start gap-3">
        <IconBadge icon="cart-outline" color={tint} size="lg" />
        <View className="min-w-0 flex-1">
          <AppText variant="heading" numberOfLines={2}>
            {list.name}
          </AppText>
          <AppText variant="caption" muted className="mt-0.5 text-[12px]" numberOfLines={1}>
            {dateLine}
          </AppText>
        </View>
        <StatusChip status={list.status} />
      </View>

      {list.description ? (
        <AppText variant="caption" muted className="mt-2.5" numberOfLines={2}>
          {list.description}
        </AppText>
      ) : null}

      <View className="mt-3.5 gap-1.5">
        <View className="flex-row items-center justify-between gap-3">
          <AppText variant="caption" muted>
            {ratioLabel(list.purchasedCount, list.itemCount)}
          </AppText>
          {remaining > 0 ? (
            <View
              className="rounded-full px-2 py-0.5"
              style={{ backgroundColor: `${tint}14` }}
            >
              <AppText variant="caption" className="text-[11px] font-medium" style={{ color: tint }}>
                {`${remaining} ${t.itemsRemaining}`}
              </AppText>
            </View>
          ) : (
            <AppText variant="caption" muted>
              {`${Math.round(ratio * 100)}%`}
            </AppText>
          )}
        </View>
        <ProgressBar
          value={list.purchasedCount}
          max={Math.max(1, list.itemCount)}
          color={completed ? palette.success : tint}
        />
      </View>

      <View className="mt-3.5 flex-row items-center justify-between gap-3">
        <View className="flex-row items-center gap-1.5">
          <Ionicons name="receipt-outline" size={14} color={palette.textMuted} />
          <AppText variant="caption" muted>
            {list.actualTotalMinor > 0 ? t.actualTotal : t.estimatedTotal}
          </AppText>
        </View>
        <View className="flex-row items-center gap-1">
          <AppText variant="heading" className="text-[16px]">
            {hideAmounts ? MASKED_AMOUNT : formatMoney(totalMinor, currency)}
          </AppText>
          <Ionicons
            name={language === 'ar' ? 'chevron-back' : 'chevron-forward'}
            size={15}
            color={palette.textMuted}
          />
        </View>
      </View>
    </Card>
  );
});
