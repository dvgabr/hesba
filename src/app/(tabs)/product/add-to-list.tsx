import { useCallback } from 'react';

import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import {
  BackToHomeButton,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SkeletonList,
  StatePanel,
} from '@/components/common';
import { ShoppingListCard } from '@/components/shopping';
import { useProducts } from '@/features/products/useProducts';
import { productDisplayName } from '@/features/products/productMatching';
import { useShoppingLists } from '@/features/shopping-lists/useShoppingLists';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import type { ShoppingList } from '@/types';
import { paramValue } from '@/utils/params';
import { useSessionStore } from '@/store/session';

export default function AddProductToListScreen() {
  const t = useStrings();
  const language = useLanguage();
  const params = useLocalSearchParams<{ productId?: string | string[] }>();
  const productId = paramValue(params.productId);
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const { products, loading: productsLoading } = useProducts(householdId);
  const { lists, loading: listsLoading, error } = useShoppingLists(householdId);
  const product = products.find((entry) => entry.id === productId);
  const editableLists = lists.filter((list) => list.status === 'draft' || list.status === 'active');

  const openList = useCallback(
    (list: ShoppingList) => {
      if (!product) return;
      router.push({
        pathname: '/list/add-item',
        params: { listId: list.id, productId: product.id },
      });
    },
    [product],
  );

  if (!householdId || !productId) {
    return (
      <Screen>
        <BackToHomeButton />
        <StatePanel kind="error" title={t.somethingWrong} message={t.setupRequired} />
      </Screen>
    );
  }
  if (productsLoading || listsLoading) {
    return (
      <Screen>
        <BackToHomeButton />
        <SkeletonList count={4} />
      </Screen>
    );
  }
  if (!product) {
    return (
      <Screen>
        <BackToHomeButton />
        <StatePanel kind="error" title={t.somethingWrong} message={t.noProducts} />
      </Screen>
    );
  }

  return (
    <Screen testID="add-product-to-list-screen">
      <BackToHomeButton />
      <ScreenHeader
        title={t.chooseList}
        subtitle={productDisplayName(product, language)}
        eyebrow={t.addToList}
      />

      {error ? (
        <StatePanel kind="error" title={t.somethingWrong} message={error} className="mb-4" />
      ) : null}
      {editableLists.length === 0 ? (
        <StatePanel
          kind="empty"
          icon="cart-outline"
          title={t.noActiveLists}
          message={t.noActiveListsHint}
        />
      ) : (
        <View>
          {editableLists.map((list) => (
            <ShoppingListCard
              key={list.id}
              list={list}
              onPress={openList}
            />
          ))}
        </View>
      )}

      <View className="mt-5">
        <PrimaryButton
          label={t.createList}
          variant="secondary"
          icon="add"
          onPress={() => router.push('/list/create')}
        />
      </View>
    </Screen>
  );
}
