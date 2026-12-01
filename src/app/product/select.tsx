import { useState } from 'react';

import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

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
import { paramValue } from '@/utils/params';
import { useSessionStore } from '@/store/session';

export default function SelectProductScreen() {
  const t = useStrings();
  const language = useLanguage();
  const params = useLocalSearchParams<{ listId?: string | string[] }>();
  const listId = paramValue(params.listId);
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const { products, loading, error } = useProducts(householdId);
  const { categories } = useCategories(householdId);
  const [query, setQuery] = useState('');

  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const matched = filterProducts(products, query, null, 'name', language);
  const trimmed = query.trim();
  const duplicate = findDuplicateProduct(products, trimmed);
  const suggestions = trimmed ? [] : suggestProducts(products, { limit: 5, language });

  const openAddItem = (productId?: string) => {
    if (!listId) return;
    router.push({
      pathname: '/list/add-item',
      params: productId ? { listId, productId } : { listId },
    });
  };

  if (!householdId || !listId) {
    return <Screen><BackToHomeButton /><StatePanel kind="error" title={t.somethingWrong} message={t.setupRequired} /></Screen>;
  }

  return (
    <Screen testID="select-product-screen">
      <BackToHomeButton />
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

      {error ? <StatePanel kind="error" title={t.somethingWrong} message={error} className="mb-4" /> : null}
      {loading ? <StatePanel kind="loading" title={t.loading} className="mb-4" /> : null}

      {!loading && trimmed && !duplicate ? (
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

      {!loading && trimmed && duplicate ? (
        <AppText variant="caption" muted className="mb-4">{t.useExisting}</AppText>
      ) : null}

      {!trimmed && suggestions.length > 0 ? (
        <View className="mb-6">
          <AppText variant="heading" className="mb-3">{t.suggestions}</AppText>
          {suggestions.map((product) => (
            <ProductCard
              key={`suggestion-${product.id}`}
              product={product}
              category={categoryById.get(product.categoryId)}
              onPress={() => openAddItem(product.id)}
            />
          ))}
        </View>
      ) : null}

      <AppText variant="heading" className="mb-3">
        {trimmed ? `${t.products}: ${trimmed}` : t.products}
      </AppText>
      {!loading && matched.length === 0 ? (
        <StatePanel kind="empty" title={t.noMatchingProducts} message={t.noProductsHint} />
      ) : (
        matched.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            category={categoryById.get(product.categoryId)}
            onPress={() => openAddItem(product.id)}
          />
        ))
      )}

      <View className="mt-5">
        <PrimaryButton label={t.manualEntry} variant="secondary" onPress={() => openAddItem()} testID="manual-product-button" />
      </View>
    </Screen>
  );
}
