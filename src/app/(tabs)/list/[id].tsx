import { useState } from 'react';

import { router, useLocalSearchParams, usePathname } from 'expo-router';
import { Alert, Pressable, View } from 'react-native';

import { AppText, BackToHomeButton, Card, CategoryIcon, PrimaryButton, Screen, ScreenHeader, SectionHeader, StatePanel } from '@/components/common';
import { ShoppingListItemRow, StatusChip } from '@/components/shopping';
import { useCategories } from '@/features/categories/useCategories';
import { categoryName } from '@/features/categories/repository';
import { useProducts } from '@/features/products/useProducts';
import { useRecentActivity } from '@/features/activity/useRecentActivity';
import { useListDetails } from '@/features/shopping-lists/useListDetails';
import { deleteListItem, deleteShoppingList, setListStatus } from '@/features/shopping-lists/repository';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import { friendlyError } from '@/services/errors';
import type { Category, ListStatus } from '@/types';
import { formatDate } from '@/utils/dates';
import { formatMoney } from '@/utils/money';
import { paramValue } from '@/utils/params';
import { groupItemsByCategory, listProgress } from '@/utils/shopping';
import { usePreferencesStore } from '@/store/preferences';
import { useSessionStore } from '@/store/session';

export default function ListDetailScreen() {
  const t = useStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = paramValue(params.id);
  const pathname = usePathname();
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const uid = useSessionStore((state) => state.session?.uid ?? '');
  const role = useSessionStore((state) => state.session?.role ?? null);
  const currency = usePreferencesStore((state) => state.currency);
  const { list, items, loading, error } = useListDetails(householdId, id);
  const { categories } = useCategories(householdId);
  const { products } = useProducts(householdId);
  const { entries: activity } = useRecentActivity(householdId, 20);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const money = (minor: number) => formatMoney(minor, currency);
  const categoryById = new Map<string, Category>(categories.map((category) => [category.id, category]));
  const productById = new Map(products.map((product) => [product.id, product]));
  const categoryOrder = categories.map((category) => category.id);
  const groups = groupItemsByCategory(items, categoryOrder);
  const progress = listProgress(items, list?.estimatedTotalMinor ?? 0);
  const unlocked = list?.status === 'draft' || list?.status === 'active';

  const changeStatus = (status: ListStatus) => {
    if (!householdId || !id) return;
    setBusy(true);
    setActionError(null);
    void setListStatus(householdId, id, uid, status)
      .catch((cause) => setActionError(friendlyError(cause, t.saveError)))
      .finally(() => setBusy(false));
  };

  const removeList = () => {
    if (!householdId || !id) return;
    Alert.alert(t.remove, t.confirmDeleteList, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.remove,
        style: 'destructive',
        onPress: () => {
          setBusy(true);
          setActionError(null);
          void deleteShoppingList(householdId, id)
            .then(() => router.replace('/(tabs)/list'))
            .catch((cause) => setActionError(friendlyError(cause, t.saveError)))
            .finally(() => setBusy(false));
        },
      },
    ]);
  };

  const removeItem = (itemId: string, name: string) => {
    if (!householdId || !id) return;
    Alert.alert(t.remove, `${t.confirmDeleteItem}\n${name}`, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.remove,
        style: 'destructive',
        onPress: () => {
          void deleteListItem(householdId, id, itemId, uid)
            .catch((cause) => setActionError(friendlyError(cause, t.saveError)));
        },
      },
    ]);
  };

  if (!id || !householdId) {
    return <Screen><BackToHomeButton /><StatePanel kind="error" title={t.somethingWrong} message={t.setupRequired} /></Screen>;
  }
  if (loading) return <Screen><BackToHomeButton /><StatePanel kind="loading" title={t.loading} /></Screen>;
  if (error || !list) return <Screen><BackToHomeButton /><StatePanel kind="error" title={t.somethingWrong} message={error ?? t.somethingWrong} /></Screen>;

  const canManageList = role === 'admin' || list.createdBy === uid;
  const itemIds = new Set(items.map((item) => item.id));
  const relatedActivity = activity
    .filter((entry) => entry.entityId === list.id || entry.entityId === id || itemIds.has(entry.entityId))
    .slice(0, 5);

  return (
    <Screen testID="list-detail-screen">
      <BackToHomeButton />
      <ScreenHeader
        title={list.name}
        subtitle={formatDate(list.createdAt)}
      />

      <View className="mb-3 flex-row items-center gap-2">
        <StatusChip status={list.status} />
        <AppText variant="caption" muted>
          {`${progress.purchased}/${progress.total} ${t.purchased.toLowerCase()}`}
        </AppText>
      </View>

      {list.description ? <AppText variant="caption" muted className="mb-3">{list.description}</AppText> : null}
      {list.shoppingDate ? <AppText variant="caption" muted className="mb-3">{list.shoppingDate}</AppText> : null}
      {actionError ? <StatePanel kind="error" title={t.somethingWrong} message={actionError} className="mb-4" /> : null}

      <View className="mb-5 flex-row flex-wrap gap-2">
        {unlocked && canManageList ? (
          <>
            <View className="w-[48%]">
              <PrimaryButton
                label={t.edit}
                variant="secondary"
                onPress={() => router.push({ pathname: '/list/edit', params: { id } })}
              />
            </View>
            <View className="w-[48%]">
              <PrimaryButton label={t.addProduct} onPress={() => router.push({ pathname: '/product/select', params: { listId: id, returnTo: pathname } })} />
            </View>
            <View className="w-[48%]">
              <PrimaryButton label={t.complete} variant="secondary" disabled={busy} onPress={() => changeStatus('completed')} />
            </View>
            <View className="w-[48%]">
              <PrimaryButton label={t.archive} variant="secondary" disabled={busy} onPress={() => changeStatus('archived')} />
            </View>
            {list.status === 'draft' ? (
              <View className="w-full">
                <PrimaryButton label={t.remove} variant="secondary" disabled={busy} onPress={removeList} />
              </View>
            ) : null}
          </>
        ) : unlocked ? (
          <View className="w-full">
            <PrimaryButton label={t.addProduct} onPress={() => router.push({ pathname: '/product/select', params: { listId: id, returnTo: pathname } })} />
          </View>
        ) : canManageList ? (
          <View className="w-full">
            <PrimaryButton label={t.reopen} variant="secondary" disabled={busy} onPress={() => changeStatus('active')} />
          </View>
        ) : null}
      </View>

      <Card className="mb-6">
        <View className="flex-row justify-between">
          <AppText variant="caption" muted>{t.estimatedTotal}</AppText>
          <AppText variant="caption">{money(progress.estimatedTotalMinor)}</AppText>
        </View>
        <View className="mt-2 flex-row justify-between">
          <AppText variant="caption" muted>{t.actualTotal}</AppText>
          <AppText variant="caption" className="font-semibold">{money(list.actualTotalMinor || progress.actualTotalMinor)}</AppText>
        </View>
      </Card>

      <SectionHeader title={t.items} icon="cube-outline" className="mb-2" />
      {groups.length === 0 ? (
        <StatePanel kind="empty" title={t.noItems} message={t.noItemsHint} className="mb-6" />
      ) : (
        <View className="mb-6">
          {groups.map((group) => {
            const category = categoryById.get(group.categoryId);
            const isExpanded = expanded[group.categoryId] !== false;
            return (
              <View key={group.categoryId} className="mb-4">
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setExpanded((current) => ({ ...current, [group.categoryId]: !isExpanded }))}
                  className="mb-2 flex-row items-center gap-3 rounded-2xl border p-3"
                  style={{ borderColor: palette.border, backgroundColor: palette.surface }}
                >
                  {category ? <CategoryIcon icon={category.icon} color={category.color} size={36} /> : null}
                  <View className="flex-1">
                    <AppText variant="heading">
                      {category ? categoryName(category, language) : group.categoryId}
                    </AppText>
                    <AppText variant="caption" muted>
                      {`${group.purchasedCount}/${group.itemCount} ${t.purchased.toLowerCase()} · ${money(group.actualTotalMinor)}`}
                    </AppText>
                  </View>
                  <AppText variant="caption" muted>{isExpanded ? t.showLess : t.showMore}</AppText>
                </Pressable>
                {isExpanded ? (
                  <View>
                    {group.items.map((item) => (
                      <ShoppingListItemRow
                        key={item.id}
                        item={item}
                        category={category}
                        product={item.productId ? productById.get(item.productId) : undefined}
                        canRemove={role === 'admin' || item.addedBy === uid}
                        canPurchase={role === 'admin' && unlocked}
                        onEdit={() => router.push({
                          pathname: '/list/edit-item',
                          params: { listId: id, itemId: item.id },
                        })}
                        onRemove={() => removeItem(item.id, item.productNameSnapshot)}
                        onPurchase={() => router.push({
                          pathname: '/list/purchase',
                          params: { listId: id, itemId: item.id },
                        })}
                      />
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}

      <SectionHeader title={t.activity} icon="time-outline" className="mb-2" />
      {relatedActivity.length === 0 ? (
        <StatePanel kind="empty" title={t.activity} message={t.noActiveListsHint} />
      ) : (
        <Card>
          {relatedActivity.map((entry) => (
            <View key={entry.id} className="mb-3 flex-row justify-between gap-3">
              <AppText variant="caption" className="flex-1">{entry.action.replaceAll('_', ' ')}</AppText>
              <AppText variant="caption" muted>{formatDate(entry.createdAt)}</AppText>
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}
