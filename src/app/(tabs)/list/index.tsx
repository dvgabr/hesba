import { useCallback, useDeferredValue, useMemo, useState } from 'react';

import { router } from 'expo-router';
import { FlatList, Platform, View } from 'react-native';
import { Alert } from '@/components/common/Alert';

import {
  AppText,
  IconButton,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SegmentedControl,
  SkeletonList,
  StatePanel,
  TextField,
} from '@/components/common';
import { ShoppingListCard } from '@/components/shopping';
import { useShoppingLists } from '@/features/shopping-lists/useShoppingLists';
import { useStrings } from '@/hooks/useStrings';
import { friendlyError } from '@/services/errors';
import { importShoppingListFromFile } from '@/services/transfer/listFiles';
import type { ListStatus, ShoppingList } from '@/types';
import { useSessionStore } from '@/store/session';

type Filter = ListStatus | 'all';

export default function ListsScreen() {
  const t = useStrings();
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const uid = useSessionStore((state) => state.session?.uid ?? '');
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [importing, setImporting] = useState(false);
  const deferredQuery = useDeferredValue(query);
  const { lists, loading, error } = useShoppingLists(
    householdId,
    filter === 'all' ? undefined : filter,
  );

  const visible = useMemo(() => {
    const needle = deferredQuery.trim().toLowerCase();
    if (!needle) return lists;
    return lists.filter((list) => {
      const haystack = `${list.name} ${list.description ?? ''}`.toLowerCase();
      return haystack.includes(needle);
    });
  }, [deferredQuery, lists]);

  const createList = useCallback(() => router.push('/list/create'), []);

  const importList = useCallback(async () => {
    if (!householdId) return;
    setImporting(true);
    try {
      const listId = await importShoppingListFromFile(householdId, uid);
      if (!listId) return;
      Alert.alert(t.importList, t.importListSuccess);
      router.push({ pathname: '/list/[id]', params: { id: listId } });
    } catch (cause) {
      Alert.alert(t.importList, friendlyError(cause, t.importListError));
    } finally {
      setImporting(false);
    }
  }, [householdId, t, uid]);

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

  const renderItem = useCallback(
    ({ item }: { item: ShoppingList }) => <ShoppingListCard list={item} onPress={openList} />,
    [openList],
  );

  const header = useMemo(
    () => (
      <View>
        <ScreenHeader
          title={t.shoppingLists}
          subtitle={t.listsSubtitle}
          showMenu
          action={
            <View className="flex-row items-center gap-2">
              <IconButton
                icon="download-outline"
                label={t.importList}
                tone="primary"
                size="sm"
                disabled={importing}
                onPress={() => void importList()}
                testID="import-list-button"
              />
              <PrimaryButton
                label={t.createList}
                icon="add"
                size="sm"
                onPress={createList}
                testID="create-list-button"
              />
            </View>
          }
        />

        <TextField
          label={t.searchLists}
          value={query}
          onChangeText={setQuery}
          placeholder={t.searchListsHint}
          autoCapitalize="none"
          icon="search-outline"
          testID="list-search-input"
          rightAccessory={
            query ? (
              <IconButton
                icon="close-circle"
                label={t.clearSearch}
                size="sm"
                filled={false}
                onPress={() => setQuery('')}
              />
            ) : undefined
          }
        />

        <SegmentedControl
          value={filter}
          options={filters}
          onChange={setFilter}
          testID="list-filter"
        />
        {!loading && !error && visible.length > 0 ? (
          <AppText variant="caption" muted className="mb-2.5">
            {`${visible.length} · ${filter === 'all' ? t.shoppingLists : t[filter]}`}
          </AppText>
        ) : null}
      </View>
    ),
    [createList, error, filter, filters, importList, importing, query, t, visible.length, loading],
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
          <ScreenHeader title={t.shoppingLists} subtitle={t.listsSubtitle} />
          <SkeletonList count={4} />
        </View>
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(list) => list.id}
          renderItem={renderItem}
          ListHeaderComponent={header}
          ListEmptyComponent={
            <StatePanel
              kind="empty"
              icon={deferredQuery ? 'search-outline' : 'cart-outline'}
              title={
                deferredQuery
                  ? t.noMatchingLists
                  : filter === 'all'
                    ? t.noActiveLists
                    : t.noListsInFilter
              }
              message={deferredQuery ? t.searchListsHint : t.noActiveListsHint}
              actionLabel={deferredQuery ? t.clearSearch : t.createList}
              onAction={deferredQuery ? () => setQuery('') : createList}
            />
          }
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="none"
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
