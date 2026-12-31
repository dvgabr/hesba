import { useCallback, useMemo, useState } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams, usePathname } from 'expo-router';
import { Pressable, SectionList, View } from 'react-native';
import { Alert } from '@/components/common/Alert';

import {
  ActionSheet,
  ActivityRow,
  AppText,
  BackToHomeButton,
  Card,
  CategoryIcon,
  IconBadge,
  IconButton,
  PrimaryButton,
  ProgressBar,
  Screen,
  ScreenHeader,
  SectionHeader,
  SkeletonList,
  StatePanel,
  type SheetAction,
} from '@/components/common';
import { ShoppingListItemRow, StatusChip, UndoPurchaseSheet } from '@/components/shopping';
import { useCategories } from '@/features/categories/useCategories';
import { categoryName } from '@/features/categories/repository';
import { useProducts } from '@/features/products/useProducts';
import { canUndoPurchase } from '@/features/purchases/purchasePolicy';
import { undoPurchase } from '@/features/purchases/repository';
import { useListPurchaseIntents } from '@/features/purchases/useListPurchaseIntents';
import { useListPurchases } from '@/features/purchases/useListPurchases';
import { useRecentActivity } from '@/features/activity/useRecentActivity';
import { useListDetails } from '@/features/shopping-lists/useListDetails';
import {
  deleteListItem,
  deleteShoppingList,
  saveListAsTemplate,
  setListStatus,
} from '@/features/shopping-lists/repository';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import { friendlyError } from '@/services/errors';
import { deleteNoteImageFiles } from '@/services/local/noteImages';
import { exportShoppingListFile } from '@/services/transfer/listFiles';
import type { Category, ListStatus, NoteImage, ShoppingListItem } from '@/types';
import { formatDate } from '@/utils/dates';
import { formatMoney } from '@/utils/money';
import { noteImagesOf } from '@/utils/noteImages';
import { ratioLabel } from '@/utils/bidi';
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
  const { purchases: listPurchases } = useListPurchases(id);
  const { intents: listIntents } = useListPurchaseIntents(id);
  const { entries: activity } = useRecentActivity(householdId, 20);
  const [expandedOverrides, setExpandedOverrides] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [undoTarget, setUndoTarget] = useState<ShoppingListItem | null>(null);
  const [undoBusy, setUndoBusy] = useState(false);
  const [undoError, setUndoError] = useState<string | null>(null);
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
  const purchaseNotesByItem = useMemo(() => {
    const notes = new Map<string, string>();
    // Newest first; keep the latest unavailable attempt's note.
    for (const intent of listIntents) {
      if (
        intent.itemId &&
        intent.outcome === 'unavailable' &&
        intent.notes &&
        !notes.has(intent.itemId)
      ) {
        notes.set(intent.itemId, intent.notes);
      }
    }
    for (const purchase of listPurchases) {
      if (purchase.itemId && purchase.notes) notes.set(purchase.itemId, purchase.notes);
    }
    return notes;
  }, [listIntents, listPurchases]);
  const purchaseNoteImagesByItem = useMemo(() => {
    const images = new Map<string, NoteImage[]>();
    for (const intent of listIntents) {
      if (!intent.itemId || intent.outcome !== 'unavailable' || images.has(intent.itemId)) {
        continue;
      }
      const rows = noteImagesOf(intent);
      if (rows.length > 0) images.set(intent.itemId, rows);
    }
    for (const purchase of listPurchases) {
      if (!purchase.itemId) continue;
      const rows = noteImagesOf(purchase);
      if (rows.length > 0) images.set(purchase.itemId, rows);
    }
    return images;
  }, [listIntents, listPurchases]);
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
      .filter((entry) => entry.entityId === list.id || itemIds.has(entry.entityId))
      .slice(0, 6);
  }, [activity, items, list]);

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

  const openUndo = (item: ShoppingListItem) => {
    setUndoError(null);
    setUndoTarget(item);
  };

  const closeUndo = () => {
    if (undoBusy) return;
    setUndoTarget(null);
    setUndoError(null);
  };

  const confirmUndo = () => {
    if (!householdId || !id || !undoTarget || undoBusy) return;
    const itemId = undoTarget.id;
    setUndoBusy(true);
    setUndoError(null);
    setActionError(null);
    void undoPurchase(householdId, uid, { listId: id, itemId })
      .then((removedFiles) => {
        if (removedFiles.length > 0) deleteNoteImageFiles(removedFiles);
        setUndoTarget(null);
        setUndoError(null);
      })
      .catch((cause) => {
        setUndoError(friendlyError(cause, t.saveError, t.errors));
      })
      .finally(() => setUndoBusy(false));
  };

  const saveTemplate = async () => {
    if (!list) return;
    setSavingTemplate(true);
    try {
      await saveListAsTemplate(list.id, 'manual', uid);
      Alert.alert(t.saveAsTemplate, t.templateSaved);
    } catch (cause) {
      Alert.alert(t.saveAsTemplate, friendlyError(cause, t.saveError, t.errors));
    } finally {
      setSavingTemplate(false);
    }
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

  const menuActions: SheetAction[] = [];
  if (canManageList) {
    if (unlocked) {
      menuActions.push({
        key: 'edit-list',
        label: t.edit,
        icon: 'pencil-outline',
        onPress: () => router.push({ pathname: '/list/edit', params: { id } }),
      });
      menuActions.push({
        key: 'complete-list',
        label: t.complete,
        icon: 'checkmark-done-outline',
        disabled: busy || progress.total === 0,
        onPress: () => changeStatus('completed'),
      });
      menuActions.push({
        key: 'archive-list',
        label: t.archive,
        icon: 'archive-outline',
        disabled: busy,
        onPress: () => changeStatus('archived'),
      });
    } else {
      menuActions.push({
        key: 'reopen-list',
        label: t.reopen,
        icon: 'refresh-outline',
        disabled: busy,
        onPress: () => changeStatus('active'),
      });
    }
    if (list.status === 'draft') {
      menuActions.push({
        key: 'delete-list',
        label: t.remove,
        icon: 'trash-outline',
        destructive: true,
        disabled: busy,
        onPress: removeList,
      });
    }
  }
  menuActions.push({
    key: 'export-list',
    label: t.exportList,
    icon: 'share-outline',
    disabled: exporting,
    onPress: () => void exportList(),
  });
  if (canManageList && items.length > 0) {
    menuActions.push({
      key: 'save-template',
      label: t.saveAsTemplate,
      icon: 'repeat-outline',
      disabled: savingTemplate,
      onPress: () => void saveTemplate(),
    });
  }

  // Flat sections for the virtualised list: one per category, with the items
  // only present while the category is expanded.
  const sections = groups.map((group) => {
    const complete = isGroupComplete(group);
    // Finished categories start collapsed so the next shopping run is
    // visible immediately; tapping still expands them.
    const isExpanded = expandedOverrides[group.categoryId] ?? !complete;
    return {
      key: group.categoryId,
      group,
      complete,
      isExpanded,
      data: isExpanded ? group.items : [],
    };
  });

  type ListSection = (typeof sections)[number];

  const headerBlock = (
    <>
      <BackToHomeButton />

      <ScreenHeader
        title={list.name}
        subtitle={`${formatDate(list.createdAt)}${list.shoppingDate ? ` · ${t.shoppingOn} ${list.shoppingDate}` : ''}`}
        eyebrow={t.shoppingLists}
        action={
          <IconButton
            icon="ellipsis-horizontal"
            label={t.moreActions}
            onPress={() => setMenuOpen(true)}
            testID="list-more-button"
          />
        }
      />

      <View className="mb-3 flex-row flex-wrap items-center gap-2">
        <StatusChip status={list.status} />
        <AppText variant="caption" muted>
          {ratioLabel(progress.purchased, progress.total)}
        </AppText>
        {progress.pending > 0 ? (
          <View
            className="rounded-full px-2 py-0.5"
            style={{ backgroundColor: `${palette.warning}16` }}
          >
            <AppText variant="caption" className="text-[11px] font-medium" style={{ color: palette.warning }}>
              {`${progress.pending} ${t.itemsRemaining}`}
            </AppText>
          </View>
        ) : null}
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

      <Card variant={done ? 'muted' : 'accent'} className="mb-5">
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

      <SectionHeader title={t.items} icon="cube-outline" className="mb-3" />
    </>
  );

  const emptyBlock = (
    <StatePanel
      kind="empty"
      icon="basket-outline"
      title={t.noItems}
      message={t.noItemsHint}
      actionLabel={unlocked ? t.addFirstProduct : undefined}
      onAction={unlocked ? openProductSelect : undefined}
      className="mb-6"
    />
  );

  const footerBlock = (
    <>
      <SectionHeader title={t.activity} icon="time-outline" className="mb-3" />
      {relatedActivity.length === 0 ? (
        <StatePanel kind="empty" title={t.noActivity} message={t.activityHint} />
      ) : (
        <Card padded={false}>
          {relatedActivity.map((entry, index) => (
            <ActivityRow key={entry.id} entry={entry} tint={palette.primary} divided={index > 0} />
          ))}
        </Card>
      )}
    </>
  );

  const renderCategoryHeader = ({ section }: { section: ListSection }) => {
    const category = categoryById.get(section.group.categoryId);
    const { complete, isExpanded } = section;
    const tint = category?.color ?? palette.primary;
    return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isExpanded }}
                  onPress={() =>
                    setExpandedOverrides((current) => ({
                      ...current,
                      [section.group.categoryId]: !isExpanded,
                    }))
                  }
                  className="mt-1 mb-2 flex-row items-center gap-3 rounded-2xl border px-3 py-2.5 active:opacity-80"
                  style={{ borderColor: `${tint}59`, backgroundColor: `${tint}0F` }}
                >
                  {category ? (
                    <CategoryIcon icon={category.icon} color={category.color} size={34} />
                  ) : (
                    <IconBadge icon="pricetag-outline" color={tint} size="sm" />
                  )}
                  <View className="min-w-0 flex-1">
                    <View className="flex-row items-center justify-between gap-2">
                      <AppText variant="heading" numberOfLines={1} className="min-w-0 flex-1 text-[15px]">
                        {category ? categoryName(category, language) : section.group.categoryId}
                      </AppText>
                      <AppText variant="caption" muted className="shrink-0 text-[11px]">
                        {ratioLabel(section.group.purchasedCount, section.group.itemCount)}
                      </AppText>
                    </View>
                    <ProgressBar
                      value={section.group.purchasedCount}
                      max={Math.max(1, section.group.itemCount)}
                      color={tint}
                      height={4}
                      className="mt-1.5"
                    />
                    <AppText variant="caption" muted className="mt-1 text-[11px]">
                      {money(section.group.actualTotalMinor)}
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
    );
  };

  const renderItem = ({ item, section }: { item: ShoppingListItem; section: ListSection }) => {
    const category = categoryById.get(section.group.categoryId);
    return (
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
                        purchaseNotes={purchaseNotesByItem.get(item.id)}
                        purchaseNoteImages={purchaseNoteImagesByItem.get(item.id)}
                        onUndo={
                          canUndoPurchase(role, list.status, item.status)
                            ? () => openUndo(item)
                            : undefined
                        }
                        onPurchase={() =>
                          router.push({
                            pathname: '/list/purchase',
                            params: { listId: id, itemId: item.id },
                          })
                        }
                      />
    );
  };

  return (
    <Screen
      testID="list-detail-screen"
      scroll={false}
      footer={
        unlocked ? (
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
        ) : undefined
      }
    >
      <SectionList
        sections={sections}
        keyExtractor={(entry) => entry.id}
        renderItem={renderItem}
        renderSectionHeader={renderCategoryHeader}
        ListHeaderComponent={headerBlock}
        ListFooterComponent={footerBlock}
        ListEmptyComponent={emptyBlock}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingBottom: 16 }}
        keyboardShouldPersistTaps="handled"
        testID="list-detail-sections"
      />

      <ActionSheet
        visible={menuOpen}
        title={list.name}
        subtitle={t.moreActions}
        actions={menuActions}
        onClose={() => setMenuOpen(false)}
        testID="list-actions-sheet"
      />

      <UndoPurchaseSheet
        visible={undoTarget !== null}
        item={undoTarget}
        product={
          undoTarget?.productId ? productById.get(undoTarget.productId) : undefined
        }
        busy={undoBusy}
        error={undoError}
        onConfirm={confirmUndo}
        onClose={closeUndo}
      />
    </Screen>
  );
}
