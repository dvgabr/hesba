import { useCallback, useDeferredValue, useMemo, useState } from 'react';

import { router } from 'expo-router';
import { Alert, FlatList, Platform, View } from 'react-native';

import {
  AppText,
  IconButton,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SectionHeader,
  SegmentedControl,
  SkeletonList,
  StatePanel,
  TextField,
} from '@/components/common';
import { ProductCard } from '@/components/products';
import { useCategories } from '@/features/categories/useCategories';
import { categoryName } from '@/features/categories/repository';
import {
  favoriteProducts,
  filterProducts,
  type ProductSort,
} from '@/features/products/productMatching';
import { toggleProductFavorite } from '@/features/products/repository';
import { useProducts } from '@/features/products/useProducts';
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
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const { products, loading, error } = useProducts(householdId);
  const { categories } = useCategories(householdId);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sort, setSort] = useState<ProductSort>('name');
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

  const sortOptions = useMemo<{ value: ProductSort; label: string }[]>(
    () => [
      { value: 'name', label: t.sortName },
      { value: 'recent', label: t.sortRecent },
    ],
    [t.sortName, t.sortRecent],
  );
  const categoryOptions = useMemo(
    () => [
      { value: 'all', label: t.allCategories },
      ...categories.map((category) => ({
        value: category.id,
        label: categoryName(category, language),
        color: category.color,
      })),
    ],
    [categories, language, t.allCategories],
  );

  const openProduct = useCallback((product: Product) => {
    router.push({ pathname: '/product/[id]', params: { id: product.id } });
  }, []);
  const addProduct = useCallback((product: Product) => {
    router.push({ pathname: '/product/add-to-list', params: { productId: product.id } });
  }, []);
  const toggleFavorite = useCallback((product: Product) => {
    if (!householdId) return;
    void toggleProductFavorite(householdId, product.id).catch((error) => {
      Alert.alert(t.somethingWrong, friendlyError(error, t.saveError));
    });
  }, [householdId, t.saveError, t.somethingWrong]);

  const createProduct = useCallback(() => {
    router.push({ pathname: '/product/create', params: { name: query } });
  }, [query]);

  const header = useMemo(
    () => (
      <View>
        <ScreenHeader
          title={t.products}
          subtitle={t.tagline}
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

        <SegmentedControl value={sort} options={sortOptions} onChange={setSort} testID="product-sort" />
        <SegmentedControl
          value={categoryFilter}
          options={categoryOptions}
          onChange={setCategoryFilter}
          testID="product-category-filter"
        />

        {deferredQuery ? null : (
          <View className="mb-5">
            <SectionHeader title={t.favorites} icon="star" className="mb-2" />
            {favorites.length > 0 ? (
              favorites.map((product) => (
                <ProductCard
                  key={`favorite-${product.id}`}
                  product={product}
                  category={categoryById.get(product.categoryId)}
                  onPress={openProduct}
                  onAdd={addProduct}
                  onToggleFavorite={toggleFavorite}
                />
              ))
            ) : (
              <AppText variant="caption" muted>
                {t.noFavoritesHint}
              </AppText>
            )}
          </View>
        )}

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
      addProduct,
      categoryById,
      categoryFilter,
      categoryOptions,
      createProduct,
      deferredQuery,
      favorites,
      openProduct,
      query,
      sort,
      sortOptions,
      t,
      toggleFavorite,
      visible.length,
    ],
  );

  return (
    <Screen scroll={false} testID="products-screen">
      {error ? (
        <StatePanel kind="error" title={t.somethingWrong} message={error} />
      ) : loading ? (
        <View className="gap-4">
          <ScreenHeader title={t.products} subtitle={t.tagline} showMenu />
          <SkeletonList count={5} />
        </View>
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(product) => product.id}
          renderItem={({ item }) => (
            <ProductCard
              product={item}
              category={categoryById.get(item.categoryId)}
              onPress={openProduct}
              onAdd={addProduct}
              onToggleFavorite={toggleFavorite}
            />
          )}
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
    </Screen>
  );
}
