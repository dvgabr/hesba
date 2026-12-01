import { useCallback, useDeferredValue, useMemo, useState } from 'react';

import { router } from 'expo-router';
import { FlatList, Platform, View } from 'react-native';

import {
  AppText,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SegmentedControl,
  StatePanel,
  TextField,
} from '@/components/common';
import { ProductCard } from '@/components/products';
import { useCategories } from '@/features/categories/useCategories';
import { categoryName } from '@/features/categories/repository';
import { filterProducts, suggestProducts, type ProductSort } from '@/features/products/productMatching';
import { useProducts } from '@/features/products/useProducts';
import { useLanguage, useStrings } from '@/hooks/useStrings';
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
  const suggestions = useMemo(
    () => (deferredQuery ? [] : suggestProducts(products, { categoryId, limit: 4, language })),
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

  const header = useMemo(
    () => (
      <View>
        <ScreenHeader
          title={t.products}
          subtitle={t.tagline}
          action={
            <PrimaryButton
              label={t.createProduct}
              onPress={() => router.push({ pathname: '/product/create', params: { name: query } })}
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
          testID="product-search-input"
        />

        <SegmentedControl value={sort} options={sortOptions} onChange={setSort} testID="product-sort" />
        <SegmentedControl
          value={categoryFilter}
          options={categoryOptions}
          onChange={setCategoryFilter}
          testID="product-category-filter"
        />

        {suggestions.length > 0 ? (
          <View className="mb-6">
            <AppText variant="heading" className="mb-3">{t.suggestions}</AppText>
            {suggestions.map((product) => (
              <ProductCard
                key={`suggestion-${product.id}`}
                product={product}
                category={categoryById.get(product.categoryId)}
                onPress={openProduct}
                onAdd={addProduct}
              />
            ))}
          </View>
        ) : null}

        <AppText variant="heading" className="mb-3">
          {query ? `${t.products}: ${query}` : t.products}
        </AppText>
      </View>
    ),
    [
      addProduct,
      categoryById,
      categoryFilter,
      categoryOptions,
      openProduct,
      query,
      sort,
      sortOptions,
      suggestions,
      t,
    ],
  );

  return (
    <Screen scroll={false} testID="products-screen">
      {error ? (
        <StatePanel kind="error" title={t.somethingWrong} message={error} />
      ) : loading ? (
        <StatePanel kind="loading" title={t.loading} />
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
            />
          )}
          ListHeaderComponent={header}
          ListEmptyComponent={
            <StatePanel kind="empty" title={t.noMatchingProducts} message={t.noProductsHint} />
          }
          keyboardShouldPersistTaps="handled"
          initialNumToRender={8}
          maxToRenderPerBatch={10}
          windowSize={7}
          updateCellsBatchingPeriod={50}
          removeClippedSubviews={Platform.OS !== 'web'}
          style={{ flex: 1 }}
        />
      )}
    </Screen>
  );
}
