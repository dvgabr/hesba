import { useCallback, useMemo, useState } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams, usePathname } from 'expo-router';
import { Alert, Pressable, View } from 'react-native';

import {
  AppText,
  BackToHomeButton,
  Card,
  CategoryIcon,
  PrimaryButton,
  ProgressBar,
  Screen,
  ScreenHeader,
  SectionHeader,
  SkeletonList,
  StatePanel,
} from '@/components/common';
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
import { exportShoppingListFile } from '@/services/transfer/listFiles';
import type { Category, ListStatus } from '@/types';
import { activityLabel } from '@/utils/activity';
import { formatDate } from '@/utils/dates';
import { formatMoney } from '@/utils/money';
import { paramValue } from '@/utils/params';
import { groupItemsByCategory, isGroupComplete, listProgress, sortGroupsByProgress } from '@/utils/shopping';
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
  const [expandedOverrides, setExpandedOverrides] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const money = useCallback((minor: number) => formatMoney(minor, currency), [currency]);

  const categoryById = useMemo(
    () => new Map<string, Category>(categories.map((category) => [category.id, category])),
    [categories],
  );
  const productById = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products],
  );
  const groups = useMemo(
    () =>
      sortGroupsByProgress(
        groupItemsByCategory(items, categories.map((category) => category.id)),
      ),
    [categories, items],
  );
  const progress = useMemo(
    () => listProgress(items, list?.estimatedTotalMinor ?? 0),
    [items, list?.estimatedTotalMinor],
  );
  const relatedActivity = useMemo(() => {
    if (!list) return [];
    const itemIds = new Set(items.map((item) => item.id));
    return activity
      .filter((entry) => entry.entityId === list.id || entry.entityId === id || itemIds.has(entry.entityId))
      .slice(0, 6);
  }, [activity, id, items, list]);

  const unlocked = list?.status === 'draft' || list?.status === 'active';
  const canManageList = Boolean(list && (role === 'admin' || list.createdBy === uid));
  const ratio = progress.total > 0 ? progress.purchased / progress.total : 0;
  const done = progress.total > 0 && progress.purchased >= progress.total;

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
          void deleteListItem(householdId, id, itemId, uid).catch((cause) =>
            setActionError(friendlyError(cause, t.saveError)),
          );
        },
      },
    ]);
  };

  const exportList = async () => {
    if (!list) return;
    setExporting(true);
    try {
      await exportShoppingListFile(list, items, categories);
    } catch (cause) {
      Alert.alert(t.exportList, friendlyError(cause, t.exportListError));
    } finally {
      setExporting(false);
    }
  };

  if (!id || !householdId) {
    return (
      <Screen>
        <BackToHomeButton />
        <StatePanel kind="error" title={t.somethingWrong} message={t.setupRequired} />
      </Screen>
    );
  }
  if (loading && !list) {
    return (
      <Screen>
        <BackToHomeButton />
        <SkeletonList count={4} />
      </Screen>
    );
  }
  if (error || !list) {
    return (
      <Screen>
        <BackToHomeButton />
        <StatePanel kind="error" title={t.somethingWrong} message={error ?? t.somethingWrong} />
      </Screen>
    );
  }

  const openProductSelect = () =>
    router.push({ pathname: '/product/select', params: { listId: id, returnTo: pathname } });
  const openQuickAdd = () =>
    router.push({ pathname: '/list/quick-add', params: { listId: id } });

  return (
    <Screen testID="list-detail-screen">
      <BackToHomeButton />

      <ScreenHeader
        title={list.name}
        subtitle={`${formatDate(list.createdAt)}${list.shoppingDate ? ` · ${list.shoppingDate}` : ''}`}
        eyebrow={t.shoppingLists}
      />

      <View className="mb-3 flex-row flex-wrap items-center gap-2">
        <StatusChip status={list.status} />
        <AppText variant="caption" muted>
          {`${progress.purchased} / ${progress.total}`}
        </AppText>
      </View>

      {list.description ? (
        <AppText variant="caption" muted className="mb-3">
          {list.description}
        </AppText>
      ) : null}
      {actionError ? (
        <StatePanel
          kind="error"
          title={t.somethingWrong}
          message={actionError}
          className="mb-4"
        />
      ) : null}

      <Card variant={done ? 'muted' : 'accent'} className="mb-4">
        <View className="flex-row items-center justify-between gap-3">
          <AppText variant="label" accent>
            {t.shoppingProgress}
          </AppText>
          <AppText variant="caption" muted>
            {`${Math.round(ratio * 100)}%`}
          </AppText>
        </View>
        <View className="mt-2 flex-row items-end gap-2">
          <AppText variant="display" className="text-[30px]" numberOfLines={1}>
            {progress.purchased}
          </AppText>
          <AppText variant="heading" muted className="pb-1">
            {`/ ${progress.total}`}
          </AppText>
          <View className="flex-1" />
          {progress.pending > 0 ? (
            <AppText variant="caption" muted className="pb-1">
              {`${progress.pending} ${t.itemsRemaining}`}
            </AppText>
          ) : null}
        </View>
        <ProgressBar
          value={progress.purchased}
          max={Math.max(1, progress.total)}
          height={8}
          color={done ? palette.success : palette.primary}
          className="mt-2"
        />

        <View
          className="mt-4 flex-row items-center justify-between gap-3 border-t pt-3"
          style={{ borderTopColor: `${palette.primary}26` }}
        >
          <View>
            <AppText variant="caption" muted className="text-[11px]">
              {t.estimatedTotal}
            </AppText>
            <AppText variant="caption" className="font-semibold">
              {money(progress.estimatedTotalMinor)}
            </AppText>
          </View>
          <View className="items-end">
            <AppText variant="caption" muted className="text-[11px]">
              {t.actualTotal}
            </AppText>
            <AppText variant="heading" className="text-[18px]">
              {money(list.actualTotalMinor || progress.actualTotalMinor)}
            </AppText>
          </View>
        </View>
      </Card>

      {unlocked ? (
        <View className="mb-4 gap-2">
          <View className="flex-row gap-2">
            <View className="flex-1">
              <PrimaryButton
                label={t.addProduct}
                icon="add"
                onPress={openProductSelect}
                testID="list-add-product-button"
              />
            </View>
            <View className="flex-1">
              <PrimaryButton
                label={t.quickAdd}
                icon="sparkles-outline"
                variant="secondary"
                onPress={openQuickAdd}
                testID="list-quick-add-button"
              />
            </View>
          </View>
          <View className="flex-row gap-2">
            {canManageList ? (
              <>
                <View className="flex-1">
                  <PrimaryButton
                    label={t.edit}
                    icon="pencil-outline"
                    variant="secondary"
                    size="sm"
                    onPress={() => router.push({ pathname: '/list/edit', params: { id } })}
                  />
                </View>
                <View className="flex-1">
                  <PrimaryButton
                    label={t.complete}
                    icon="checkmark-done-outline"
                    variant="secondary"
                    size="sm"
                    disabled={busy || progress.total === 0}
                    onPress={() => changeStatus('completed')}
                  />
                </View>
                <View className="flex-1">
                  <PrimaryButton
                    label={t.archive}
                    icon="archive-outline"
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onPress={() => changeStatus('archived')}
                  />
                </View>
              </>
            ) : null}
          </View>
          {canManageList && list.status === 'draft' ? (
            <PrimaryButton
              label={t.remove}
              icon="trash-outline"
              variant="ghost"
              size="sm"
              disabled={busy}
              onPress={removeList}
            />
          ) : null}
        </View>
      ) : canManageList ? (
        <PrimaryButton
          label={t.reopen}
          icon="refresh-outline"
          variant="secondary"
          className="mb-4"
          disabled={busy}
          onPress={() => changeStatus('active')}
        />
      ) : null}

      <PrimaryButton
        label={t.exportList}
        icon="share-outline"
        variant="ghost"
        size="sm"
        className="mb-4"
        loading={exporting}
        onPress={() => void exportList()}
        testID="export-list-button"
      />

      <SectionHeader title={t.items} icon="cube-outline" className="mb-3" />

      {groups.length === 0 ? (
        <StatePanel
          kind="empty"
          icon="basket-outline"
          title={t.noItems}
          message={t.noItemsHint}
          actionLabel={unlocked ? t.addFirstProduct : undefined}
          onAction={unlocked ? openProductSelect : undefined}
          className="mb-6"
        />
      ) : (
        <View className="mb-4">
          {groups.map((group) => {
            const category = categoryById.get(group.categoryId);
            const complete = isGroupComplete(group);
            // Finished categories start collapsed so the next shopping run is
            // visible immediately; tapping still expands them.
            const isExpanded = expandedOverrides[group.categoryId] ?? !complete;
            const tint = category?.color ?? palette.primary;
            return (
              <View key={group.categoryId} className="mb-4">
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isExpanded }}
                  onPress={() =>
                    setExpandedOverrides((current) => ({
                      ...current,
                      [group.categoryId]: !isExpanded,
                    }))
                  }
                  className="mb-2 flex-row items-center gap-3 rounded-2xl border px-3 py-2.5 active:opacity-80"
                  style={{ borderColor: `${tint}59`, backgroundColor: `${tint}0F` }}
                >
                  {category ? (
                    <CategoryIcon icon={category.icon} color={category.color} size={34} />
                  ) : null}
                  <View className="min-w-0 flex-1">
                    <AppText variant="heading" numberOfLines={1} className="text-[15px]">
                      {category ? categoryName(category, language) : group.categoryId}
                    </AppText>
                    <AppText variant="caption" muted className="text-[12px]">
                      {`${group.purchasedCount} / ${group.itemCount} · ${money(group.actualTotalMinor)}`}
                    </AppText>
                  </View>
                  {complete ? (
                    <Ionicons name="checkmark-circle" size={17} color={palette.success} />
                  ) : null}
                  <View className="shrink-0">
                    <Ionicons
                      name={isExpanded ? 'chevron-up' : 'chevron-down'}
                      size={17}
                      color={palette.textMuted}
                    />
                  </View>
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
                        onEdit={() =>
                          router.push({
                            pathname: '/list/edit-item',
                            params: { listId: id, itemId: item.id },
                          })
                        }
                        onRemove={() => removeItem(item.id, item.productNameSnapshot)}
                        onPurchase={() =>
                          router.push({
                            pathname: '/list/purchase',
                            params: { listId: id, itemId: item.id },
                          })
                        }
                      />
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}

      <SectionHeader title={t.activity} icon="time-outline" className="mb-3" />
      {relatedActivity.length === 0 ? (
        <StatePanel kind="empty" title={t.noActivity} message={t.activityHint} />
      ) : (
        <Card padded={false}>
          {relatedActivity.map((entry, index) => (
            <View
              key={entry.id}
              className="flex-row items-center gap-3 px-4 py-3"
              style={
                index > 0 ? { borderTopWidth: 1, borderTopColor: palette.border } : undefined
              }
            >
              <View className="h-2 w-2 rounded-full" style={{ backgroundColor: palette.primary }} />
              <AppText variant="caption" className="min-w-0 flex-1" numberOfLines={2}>
                {activityLabel(entry, t)}
              </AppText>
              <AppText variant="caption" muted className="text-[11px]">
                {formatDate(entry.createdAt)}
              </AppText>
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}
