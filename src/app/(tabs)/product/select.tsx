import { useCallback, useDeferredValue, useMemo, useState } from 'react';

import { router, useLocalSearchParams } from 'expo-router';
import { FlatList, Platform, View } from 'react-native';

import { AppText, BackToHomeButton, PrimaryButton, Screen, StatePanel, TextField } from '@/components/common';
import { ProductCard } from '@/components/products';
import { useCategories } from '@/features/categories/useCategories';
import {
  filterProducts,
  findDuplicateProduct,
  suggestProducts,
} from '@/features/products/productMatching';
import { useProducts } from '@/features/products/useProducts';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import type { Product } from '@/types';
import { paramValue } from '@/utils/params';
import { useSessionStore } from '@/store/session';

export default function SelectProductScreen() {
  const t = useStrings();
  const language = useLanguage();
  const params = useLocalSearchParams<{ listId?: string | string[]; returnTo?: string | string[] }>();
  const listId = paramValue(params.listId);
  const returnTo = paramValue(params.returnTo);
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const { products, loading, error } = useProducts(householdId);
  const { categories } = useCategories(householdId);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);

  const categoryById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  );
  const matched = useMemo(
    () => filterProducts(products, deferredQuery, null, 'name', language),
    [products, deferredQuery, language],
  );
  const trimmed = deferredQuery.trim();
  const duplicate = useMemo(() => findDuplicateProduct(products, trimmed), [products, trimmed]);
  const suggestions = useMemo(
    () => (trimmed ? [] : suggestProducts(products, { limit: 5, language })),
    [products, trimmed, language],
  );

  const openAddItem = useCallback(
    (product?: Product) => {
      if (!listId) return;
      router.push({
        pathname: '/list/add-item',
        params: product ? { listId, productId: product.id } : { listId },
      });
    },
    [listId],
  );

  const header = useMemo(
    () => (
      <View>
        <BackToHomeButton returnTo={returnTo ?? undefined} />
        <AppText variant="title" className="mb-2">{t.addProduct}</AppText>
        <AppText variant="caption" muted className="mb-6">{t.searchProductsBoth}</AppText>

        <TextField
          label={t.searchProducts}
          value={query}
          onChangeText={setQuery}
          placeholder={t.searchProductsBoth}
          autoCapitalize="none"
          testID="select-product-search-input"
        />

        {trimmed && !duplicate ? (
          <View className="mb-5">
            <PrimaryButton
              label={`${t.createProduct}: ${trimmed}`}
              onPress={() => router.push({
                pathname: '/product/create',
                params: { listId, name: trimmed },
              })}
              testID="create-product-from-search-button"
            />
          </View>
        ) : null}

        {trimmed && duplicate ? (
          <AppText variant="caption" muted className="mb-4">{t.useExisting}</AppText>
        ) : null}

        {suggestions.length > 0 ? (
          <View className="mb-6">
            <AppText variant="heading" className="mb-3">{t.suggestions}</AppText>
            {suggestions.map((product) => (
              <ProductCard
                key={`suggestion-${product.id}`}
                product={product}
                category={categoryById.get(product.categoryId)}
                onPress={openAddItem}
              />
            ))}
          </View>
        ) : null}

        <AppText variant="heading" className="mb-3">
          {trimmed ? `${t.products}: ${trimmed}` : t.products}
        </AppText>
      </View>
    ),
    [
      categoryById,
      duplicate,
      listId,
      openAddItem,
      query,
      returnTo,
      suggestions,
      t,
      trimmed,
    ],
  );

  if (!householdId || !listId) {
    return <Screen><BackToHomeButton returnTo={returnTo ?? undefined} /><StatePanel kind="error" title={t.somethingWrong} message={t.setupRequired} /></Screen>;
  }

  return (
    <Screen scroll={false} testID="select-product-screen">
      {error ? (
        <StatePanel kind="error" title={t.somethingWrong} message={error} className="mb-4" />
      ) : (
        <FlatList
          data={loading ? [] : matched}
          keyExtractor={(product) => product.id}
          renderItem={({ item }) => (
            <ProductCard
              product={item}
              category={categoryById.get(item.categoryId)}
              onPress={openAddItem}
            />
          )}
          ListHeaderComponent={header}
          ListEmptyComponent={
            loading
              ? <StatePanel kind="loading" title={t.loading} className="mb-4" />
              : <StatePanel kind="empty" title={t.noMatchingProducts} message={t.noProductsHint} />
          }
          ListFooterComponent={
            <View className="mt-5">
              <PrimaryButton
                label={t.manualEntry}
                variant="secondary"
                onPress={() => openAddItem()}
                testID="manual-product-button"
              />
            </View>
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
