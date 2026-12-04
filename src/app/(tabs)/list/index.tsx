import { useCallback, useMemo, useState } from 'react';

import { router } from 'expo-router';
import { FlatList, Platform, View } from 'react-native';

import {
  AppText,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SegmentedControl,
  SkeletonList,
  StatePanel,
} from '@/components/common';
import { ShoppingListCard } from '@/components/shopping';
import { useShoppingLists } from '@/features/shopping-lists/useShoppingLists';
import { useStrings } from '@/hooks/useStrings';
import type { ListStatus, ShoppingList } from '@/types';
import { useSessionStore } from '@/store/session';

type Filter = ListStatus | 'all';

export default function ListsScreen() {
  const t = useStrings();
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const [filter, setFilter] = useState<Filter>('all');
  const { lists, loading, error } = useShoppingLists(
    householdId,
    filter === 'all' ? undefined : filter,
  );

  const createList = useCallback(() => router.push('/list/create'), []);

  const filters = useMemo<{ value: Filter; label: string }[]>(
    () => [
      { value: 'all', label: t.all },
      { value: 'active', label: t.active },
      { value: 'draft', label: t.draft },
      { value: 'completed', label: t.completed },
      { value: 'archived', label: t.archived },
    ],
    [t.active, t.all, t.archived, t.completed, t.draft],
  );

  const openList = useCallback((list: ShoppingList) => {
    router.push({ pathname: '/list/[id]', params: { id: list.id } });
  }, []);

  const header = useMemo(
    () => (
      <View>
        <ScreenHeader
          title={t.shoppingLists}
          subtitle={t.tagline}
          action={
            <PrimaryButton
              label={t.createList}
              icon="add"
              size="sm"
              onPress={createList}
              testID="create-list-button"
            />
          }
        />
        <SegmentedControl
          value={filter}
          options={filters}
          onChange={setFilter}
          testID="list-filter"
        />
        {!loading && !error && lists.length > 0 ? (
          <AppText variant="caption" muted className="mb-2.5">
            {`${lists.length} · ${filter === 'all' ? t.shoppingLists : t[filter]}`}
          </AppText>
        ) : null}
      </View>
    ),
    [createList, error, filter, filters, lists.length, loading, t],
  );

  return (
    <Screen scroll={false} testID="lists-screen">
      {error ? (
        <StatePanel
          kind="error"
          title={t.somethingWrong}
          message={error}
          actionLabel={t.tryAgain}
          onAction={() => router.reload()}
        />
      ) : loading ? (
        <View className="gap-4">
          <ScreenHeader title={t.shoppingLists} subtitle={t.tagline} />
          <SkeletonList count={4} />
        </View>
      ) : (
        <FlatList
          data={lists}
          keyExtractor={(list) => list.id}
          renderItem={({ item }) => <ShoppingListCard list={item} onPress={openList} />}
          ListHeaderComponent={header}
          ListEmptyComponent={
            <StatePanel
              kind="empty"
              icon="cart-outline"
              title={filter === 'all' ? t.noActiveLists : t.noListsInFilter}
              message={t.noActiveListsHint}
              actionLabel={t.createList}
              onAction={createList}
            />
          }
          initialNumToRender={8}
          maxToRenderPerBatch={10}
          windowSize={7}
          updateCellsBatchingPeriod={50}
          removeClippedSubviews={Platform.OS !== 'web'}
          contentContainerStyle={{ paddingBottom: 8 }}
          style={{ flex: 1 }}
        />
      )}
    </Screen>
  );
}
