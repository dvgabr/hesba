import { useCallback, useDeferredValue, useMemo, useState } from 'react';

import { router, useLocalSearchParams } from 'expo-router';
import { FlatList, Platform, View } from 'react-native';

import {
  AppText,
  BackToHomeButton,
  IconButton,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SectionHeader,
  SkeletonList,
  StatePanel,
  TextField,
} from '@/components/common';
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

  // The search box changes on every keystroke. Everything under it must not be
  // rebuilt with it, so the live `query` only feeds this small block.
  const searchBlock = useMemo(
    () => (
      <View>
        <BackToHomeButton returnTo={returnTo ?? undefined} />
        <ScreenHeader
          title={t.addProduct}
          subtitle={t.searchProductsBoth}
          eyebrow={t.items}
        />

        <TextField
          label={t.searchProducts}
          value={query}
          onChangeText={setQuery}
          placeholder={t.searchProductsBoth}
          autoCapitalize="none"
          icon="search-outline"
          testID="select-product-search-input"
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
    [query, returnTo, t],
  );

  const listControls = useMemo(
    () => (
      <View>
        {trimmed && !duplicate ? (
          <View className="mb-5">
            <PrimaryButton
              label={`${t.createProduct}: ${trimmed}`}
              icon="add"
              variant="secondary"
              onPress={() =>
                router.push({
                  pathname: '/product/create',
                  params: { listId, name: trimmed },
                })
              }
              testID="create-product-from-search-button"
            />
          </View>
        ) : null}

        {trimmed && duplicate ? (
          <AppText variant="caption" muted className="mb-4">
            {t.useExisting}
          </AppText>
        ) : null}

        <PrimaryButton
          label={t.manualEntry}
          icon="create-outline"
          variant="secondary"
          size="sm"
          className="mb-5 self-start"
          onPress={() => openAddItem()}
          testID="manual-product-button"
        />

        {suggestions.length > 0 ? (
          <View className="mb-4">
            <SectionHeader title={t.suggestions} icon="sparkles-outline" className="mb-2" />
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

        <View className="mb-2 flex-row items-center justify-between gap-2">
          <AppText variant="heading" numberOfLines={1} className="min-w-0 flex-1">
            {trimmed ? `${t.products}: ${trimmed}` : t.products}
          </AppText>
          <AppText variant="caption" muted>
            {String(matched.length)}
          </AppText>
        </View>
      </View>
    ),
    [
      categoryById,
      duplicate,
      listId,
      matched.length,
      openAddItem,
      suggestions,
      t,
      trimmed,
    ],
  );

  const header = (
    <View>
      {searchBlock}
      {listControls}
    </View>
  );

  if (!householdId || !listId) {
    return (
      <Screen>
        <BackToHomeButton returnTo={returnTo ?? undefined} />
        <StatePanel kind="error" title={t.somethingWrong} message={t.setupRequired} />
      </Screen>
    );
  }

  return (
    <Screen scroll={false} testID="select-product-screen">
      {error ? (
        <StatePanel kind="error" title={t.somethingWrong} message={error} className="mb-4" />
      ) : loading ? (
        <View className="gap-4">
          <BackToHomeButton returnTo={returnTo ?? undefined} />
          <ScreenHeader title={t.addProduct} subtitle={t.searchProductsBoth} eyebrow={t.items} />
          <SkeletonList count={5} />
        </View>
      ) : (
        <FlatList
          data={matched}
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
            <StatePanel
              kind="empty"
              icon="search-outline"
              title={t.noMatchingProducts}
              message={t.searchEmptyHint}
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
