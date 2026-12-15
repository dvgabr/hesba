import { useCallback, useDeferredValue, useMemo, useState } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { FlatList, Platform, Pressable, ScrollView, View } from 'react-native';
import { Alert } from '@/components/common/Alert';

import {
  AppText,
  ChoiceSheet,
  IconButton,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SectionHeader,
  SkeletonList,
  StatePanel,
  TextField,
  type SheetChoice,
} from '@/components/common';
import { ProductCard } from '@/components/products';
import { useCategories } from '@/features/categories/useCategories';
import { categoryName } from '@/features/categories/repository';
import {
  favoriteProducts,
  filterProducts,
  productDisplayName,
  type ProductSort,
} from '@/features/products/productMatching';
import { toggleProductFavorite } from '@/features/products/repository';
import { useProducts } from '@/features/products/useProducts';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import { friendlyError } from '@/services/errors';
import type { Product } from '@/types';
import { useSessionStore } from '@/store/session';

/**
 * Catalog screen. The list is virtualized because the seeded catalog has over
 * a hundred rows: mounting every card at once was the main source of the slow
 * first open. Search input is deferred so typing stays responsive while the
 * filtered list catches up.
 */
export default function ProductsScreen() {
  const t = useStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const { products, loading, error } = useProducts(householdId);
  const { categories } = useCategories(householdId);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sort, setSort] = useState<ProductSort>('name');
  const [filterOpen, setFilterOpen] = useState(false);
  const deferredQuery = useDeferredValue(query);

  const categoryId = categoryFilter === 'all' ? null : categoryFilter;
  const categoryById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  );

  const visible = useMemo(
    () => filterProducts(products, deferredQuery, categoryId, sort, language),
    [products, deferredQuery, categoryId, sort, language],
  );
  const favorites = useMemo(
    () => (deferredQuery ? [] : favoriteProducts(products, { categoryId, language })),
    [products, deferredQuery, categoryId, language],
  );

  const categoryChoices = useMemo<SheetChoice<string>[]>(
    () => [
      { value: 'all', label: t.allCategories, icon: 'apps-outline' },
      ...categories.map((category) => ({
        value: category.id,
        label: categoryName(category, language),
        color: category.color,
      })),
    ],
    [categories, language, t.allCategories],
  );
  const selectedCategory =
    categoryFilter === 'all' ? undefined : categoryById.get(categoryFilter);
  const selectedCategoryLabel =
    categoryFilter === 'all'
      ? t.allCategories
      : selectedCategory
        ? categoryName(selectedCategory, language)
        : categoryFilter;

  const openProduct = useCallback((product: Product) => {
    router.push({ pathname: '/product/[id]', params: { id: product.id } });
  }, []);
  const addProduct = useCallback((product: Product) => {
    router.push({ pathname: '/product/add-to-list', params: { productId: product.id } });
  }, []);
  const toggleFavorite = useCallback((product: Product) => {
    if (!householdId) return;
    void toggleProductFavorite(householdId, product.id).catch((error) => {
      Alert.alert(t.somethingWrong, friendlyError(error, t.saveError, t.errors));
    });
  }, [householdId, t.errors, t.saveError, t.somethingWrong]);

  const createProduct = useCallback(() => {
    router.push({ pathname: '/product/create', params: { name: query } });
  }, [query]);

  const toggleSort = useCallback(() => {
    setSort((current) => (current === 'name' ? 'recent' : 'name'));
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: Product }) => (
      <ProductCard
        product={item}
        category={categoryById.get(item.categoryId)}
        onPress={openProduct}
        onAdd={addProduct}
        onToggleFavorite={toggleFavorite}
      />
    ),
    [addProduct, categoryById, openProduct, toggleFavorite],
  );

  // The search box changes on every keystroke; everything below it (sort and
  // filter chips, favorites strip, heading) must not be rebuilt with it, or each
  // keypress re-renders the whole header. They are memoized separately and the
  // search block is the only part that depends on the live `query`.
  const searchBlock = useMemo(
    () => (
      <View>
        <ScreenHeader
          title={t.products}
          subtitle={t.productsSubtitle}
          showMenu
          action={
            <PrimaryButton
              label={t.createProduct}
              icon="add"
              size="sm"
              onPress={createProduct}
              testID="create-product-button"
            />
          }
        />

        <TextField
          label={t.searchProducts}
          value={query}
          onChangeText={setQuery}
          placeholder={t.searchProductsBoth}
          autoCapitalize="none"
          icon="search-outline"
          testID="product-search-input"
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

      </View>
    ),
    [createProduct, query, t],
  );

  const listControls = useMemo(
    () => (
      <View>
        <View className="mb-4 flex-row gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t.sortBy}: ${sort === 'name' ? t.sortName : t.sortRecent}`}
            onPress={toggleSort}
            testID="product-sort"
            className="min-h-10 min-w-0 flex-1 flex-row items-center gap-1.5 rounded-full border px-3 py-2 active:opacity-70"
            style={{ borderColor: palette.border, backgroundColor: palette.surface }}
          >
            <Ionicons name="swap-vertical-outline" size={15} color={palette.primary} />
            <AppText variant="caption" numberOfLines={1} className="min-w-0 flex-1">
              {sort === 'name' ? t.sortName : t.sortRecent}
            </AppText>
            <Ionicons name="repeat-outline" size={13} color={palette.textMuted} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t.filters}: ${selectedCategoryLabel}`}
            onPress={() => setFilterOpen(true)}
            testID="product-category-filter"
            className="min-h-10 min-w-0 flex-1 flex-row items-center gap-1.5 rounded-full border px-3 py-2 active:opacity-70"
            style={{
              borderColor: categoryFilter === 'all' ? palette.border : `${palette.primary}66`,
              backgroundColor: categoryFilter === 'all' ? palette.surface : `${palette.primary}10`,
            }}
          >
            <Ionicons name="funnel-outline" size={14} color={palette.primary} />
            <AppText variant="caption" numberOfLines={1} className="min-w-0 flex-1">
              {selectedCategoryLabel}
            </AppText>
            <Ionicons name="chevron-down" size={13} color={palette.textMuted} />
          </Pressable>
        </View>

        {deferredQuery ? null : favorites.length > 0 ? (
          <View className="mb-4">
            <SectionHeader
              title={t.favorites}
              icon="star"
              tint={palette.warning}
              className="mb-2"
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
              style={{ flexGrow: 0 }}
            >
              {favorites.map((product) => (
                <Pressable
                  key={`favorite-${product.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={productDisplayName(product, language)}
                  onPress={() => openProduct(product)}
                  className="max-w-[220px] flex-row items-center gap-2 rounded-full border px-3 py-2 active:opacity-70"
                  style={{
                    borderColor: `${palette.warning}44`,
                    backgroundColor: `${palette.warning}0F`,
                  }}
                >
                  <Ionicons name="star" size={13} color={palette.warning} />
                  <AppText variant="caption" numberOfLines={1} className="text-[12px]">
                    {productDisplayName(product, language)}
                  </AppText>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        <View className="mb-2 flex-row items-center justify-between gap-2">
          <AppText variant="heading" numberOfLines={1} className="min-w-0 flex-1">
            {deferredQuery ? `${t.products}: ${deferredQuery}` : t.products}
          </AppText>
          <AppText variant="caption" muted>
            {String(visible.length)}
          </AppText>
        </View>
      </View>
    ),
    [
      categoryFilter,
      deferredQuery,
      favorites,
      language,
      openProduct,
      palette,
      selectedCategoryLabel,
      sort,
      t,
      toggleSort,
      visible.length,
    ],
  );

  const header = (
    <View>
      {searchBlock}
      {listControls}
    </View>
  );

  return (
    <Screen scroll={false} testID="products-screen">
      {error ? (
        <StatePanel kind="error" title={t.somethingWrong} message={error} />
      ) : loading ? (
        <View className="gap-4">
          <ScreenHeader title={t.products} subtitle={t.productsSubtitle} showMenu />
          <SkeletonList count={5} />
        </View>
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(product) => product.id}
          renderItem={renderItem}
          ListHeaderComponent={header}
          ListEmptyComponent={
            <StatePanel
              kind="empty"
              icon="search-outline"
              title={t.noMatchingProducts}
              message={deferredQuery ? t.searchEmptyHint : t.noProductsHint}
              actionLabel={deferredQuery ? t.clearSearch : t.createProduct}
              onAction={deferredQuery ? () => setQuery('') : createProduct}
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

      <ChoiceSheet
        visible={filterOpen}
        title={t.filters}
        subtitle={t.category}
        choices={categoryChoices}
        value={categoryFilter}
        onSelect={setCategoryFilter}
        onClose={() => setFilterOpen(false)}
        testID="product-filter-sheet"
      />
    </Screen>
  );
}
