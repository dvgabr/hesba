import { useState } from 'react';

import { router } from 'expo-router';
import { View } from 'react-native';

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
import { useSessionStore } from '@/store/session';

export default function ProductsScreen() {
  const t = useStrings();
  const language = useLanguage();
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const { products, loading, error } = useProducts(householdId);
  const { categories } = useCategories(householdId);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sort, setSort] = useState<ProductSort>('name');

  const categoryId = categoryFilter === 'all' ? null : categoryFilter;
  const visible = filterProducts(products, query, categoryId, sort, language);
  const suggestions = suggestProducts(products, { categoryId, limit: 4, language });
  const categoryById = new Map(categories.map((category) => [category.id, category]));

  const sortOptions: { value: ProductSort; label: string }[] = [
    { value: 'name', label: t.sortName },
    { value: 'recent', label: t.sortRecent },
  ];
  const categoryOptions = [
    { value: 'all', label: t.allCategories },
    ...categories.map((category) => ({
      value: category.id,
      label: categoryName(category, language),
      color: category.color,
    })),
  ];

  return (
    <Screen testID="products-screen">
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

      {error ? (
        <StatePanel kind="error" title={t.somethingWrong} message={error} />
      ) : loading ? (
        <StatePanel kind="loading" title={t.loading} />
      ) : (
        <View>
          {!query && suggestions.length > 0 ? (
            <View className="mb-6">
              <AppText variant="heading" className="mb-3">{t.suggestions}</AppText>
              {suggestions.map((product) => (
                <ProductCard
                  key={`suggestion-${product.id}`}
                  product={product}
                  category={categoryById.get(product.categoryId)}
                  onPress={() => router.push({ pathname: '/product/[id]', params: { id: product.id } })}
                  onAdd={() => router.push({ pathname: '/product/add-to-list', params: { productId: product.id } })}
                />
              ))}
            </View>
          ) : null}

          <AppText variant="heading" className="mb-3">
            {query ? `${t.products}: ${query}` : t.products}
          </AppText>
          {visible.length === 0 ? (
            <StatePanel kind="empty" title={t.noMatchingProducts} message={t.noProductsHint} />
          ) : (
            visible.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                category={categoryById.get(product.categoryId)}
                onPress={() => router.push({ pathname: '/product/[id]', params: { id: product.id } })}
                onAdd={() => router.push({ pathname: '/product/add-to-list', params: { productId: product.id } })}
              />
            ))
          )}
        </View>
      )}
    </Screen>
  );
}
