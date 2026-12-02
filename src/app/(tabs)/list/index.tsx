import { useState } from 'react';

import { router } from 'expo-router';
import { View } from 'react-native';

import {
  PrimaryButton,
  Screen,
  ScreenHeader,
  SegmentedControl,
  StatePanel,
} from '@/components/common';
import { ShoppingListCard } from '@/components/shopping';
import { useShoppingLists } from '@/features/shopping-lists/useShoppingLists';
import { useStrings } from '@/hooks/useStrings';
import type { ListStatus } from '@/types';
import { useSessionStore } from '@/store/session';

type Filter = ListStatus | 'all';

export default function ListsScreen() {
  const t = useStrings();
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const [filter, setFilter] = useState<Filter>('all');
  const { lists, loading, error } = useShoppingLists(householdId, filter === 'all' ? undefined : filter);

  const filters: { value: Filter; label: string }[] = [
    { value: 'all', label: t.shoppingLists },
    { value: 'active', label: t.active },
    { value: 'draft', label: t.draft },
    { value: 'completed', label: t.completed },
    { value: 'archived', label: t.archived },
  ];

  return (
    <Screen testID="lists-screen">
      <ScreenHeader
        title={t.shoppingLists}
        subtitle={t.tagline}
        action={
          <PrimaryButton
            label={t.createList}
            onPress={() => router.push('/list/create')}
            testID="create-list-button"
          />
        }
      />

      <SegmentedControl value={filter} options={filters} onChange={setFilter} testID="list-filter" />

      {error ? (
        <StatePanel kind="error" title={t.somethingWrong} message={error} actionLabel={t.tryAgain} onAction={() => router.reload()} />
      ) : loading ? (
        <StatePanel kind="loading" title={t.loading} />
      ) : lists.length === 0 ? (
        <StatePanel kind="empty" title={t.noActiveLists} message={t.noActiveListsHint} />
      ) : (
        <View>
          {lists.map((list) => (
            <ShoppingListCard
              key={list.id}
              list={list}
              onPress={() => router.push({ pathname: '/list/[id]', params: { id: list.id } })}
            />
          ))}
        </View>
      )}
    </Screen>
  );
}
