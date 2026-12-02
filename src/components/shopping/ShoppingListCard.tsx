import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import { AppText, Card } from '@/components/common';
import { StatusChip } from './StatusChip';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import type { ShoppingList } from '@/types';
import { formatDate } from '@/utils/dates';
import { formatMoney } from '@/utils/money';
import { usePreferencesStore } from '@/store/preferences';

export function ShoppingListCard({ list, onPress }: { list: ShoppingList; onPress: () => void }) {
  const t = useStrings();
  const { palette } = useAppTheme();
  const currency = usePreferencesStore((state) => state.currency);

  return (
    <Card onPress={onPress} testID={`shopping-list-${list.id}`} className="mb-3">
      <View className="flex-row items-start justify-between gap-3">
        <View className="min-w-0 flex-1 flex-row items-start gap-3">
          <View
            accessible={false}
            testID="shopping-list-icon"
            className="h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: `${palette.primary}1F` }}
          >
            <Ionicons name="list-outline" size={18} color={palette.primary} />
          </View>
          <View className="min-w-0 flex-1">
            <AppText variant="heading" numberOfLines={2}>{list.name}</AppText>
            <AppText variant="caption" muted className="mt-1">
              {formatDate(list.createdAt)}
            </AppText>
          </View>
        </View>
        <StatusChip status={list.status} />
      </View>
      {list.description ? (
        <AppText variant="caption" muted className="mt-3" numberOfLines={2}>
          {list.description}
        </AppText>
      ) : null}
      <View className="mt-4 flex-row justify-between gap-3">
        <AppText variant="caption" style={{ color: palette.textMuted }}>
          {`${list.itemCount} ${t.items.toLowerCase()} · ${list.purchasedCount} ${t.purchased.toLowerCase()}`}
        </AppText>
        <AppText variant="caption" className="font-semibold">
          {formatMoney(list.actualTotalMinor || list.estimatedTotalMinor, currency)}
        </AppText>
      </View>
    </Card>
  );
}
