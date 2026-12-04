import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import { AppText, Card, ProgressBar } from '@/components/common';
import { StatusChip } from './StatusChip';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import { COLORS } from '@/theme';
import type { ShoppingList } from '@/types';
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

export function ShoppingListCard({
  list,
  onPress,
}: {
  list: ShoppingList;
  /** Receives the list so callers can pass one stable callback for every row. */
  onPress: (list: ShoppingList) => void;
}) {
  const t = useStrings();
  const { palette } = useAppTheme();
  const currency = usePreferencesStore((state) => state.currency);
  const hideAmounts = usePreferencesStore((state) => state.hideAmounts);
  const totalMinor = list.actualTotalMinor || list.estimatedTotalMinor;
  const ratio = list.itemCount > 0 ? list.purchasedCount / list.itemCount : 0;
  const completed = list.purchasedCount >= list.itemCount && list.itemCount > 0;
  const tint =
    list.status === 'completed'
      ? palette.success
      : list.status === 'archived'
        ? palette.textMuted
        : tintForList(list.id);

  return (
    <Card onPress={() => onPress(list)} testID={`shopping-list-${list.id}`} className="mb-3" tint={tint}>
      <View className="flex-row items-start gap-3">
        <View
          accessible={false}
          testID="shopping-list-icon"
          className="h-11 w-11 shrink-0 items-center justify-center rounded-xl"
          style={{ backgroundColor: `${tint}16` }}
        >
          <Ionicons name="cart-outline" size={21} color={tint} />
        </View>
        <View className="min-w-0 flex-1">
          <AppText variant="heading" numberOfLines={2}>
            {list.name}
          </AppText>
          <AppText variant="caption" muted className="mt-0.5">
            {formatDate(list.createdAt)}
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
            {`${list.purchasedCount} / ${list.itemCount}`}
          </AppText>
          <AppText variant="caption" muted>
            {`${Math.round(ratio * 100)}%`}
          </AppText>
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
        <AppText variant="heading" className="text-[16px]">
          {hideAmounts ? MASKED_AMOUNT : formatMoney(totalMinor, currency)}
        </AppText>
      </View>
    </Card>
  );
}
