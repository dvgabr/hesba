import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { AppText, BackToHomeButton, PrimaryButton, Screen, StatePanel } from '@/components/common';
import { ShoppingListCard } from '@/components/shopping';
import { useProducts } from '@/features/products/useProducts';
import { productDisplayName } from '@/features/products/productMatching';
import { useShoppingLists } from '@/features/shopping-lists/useShoppingLists';
import { useLanguage, useStrings } from '@/hooks/useStrings';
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

  if (!householdId || !productId) {
    return <Screen><BackToHomeButton /><StatePanel kind="error" title={t.somethingWrong} message={t.setupRequired} /></Screen>;
  }
  if (productsLoading || listsLoading) {
    return <Screen><BackToHomeButton /><StatePanel kind="loading" title={t.loading} /></Screen>;
  }
  if (!product) {
    return <Screen><BackToHomeButton /><StatePanel kind="error" title={t.somethingWrong} message={t.noProducts} /></Screen>;
  }

  return (
    <Screen testID="add-product-to-list-screen">
      <BackToHomeButton />
      <AppText variant="title" className="mb-2">{t.chooseList}</AppText>
      <AppText variant="caption" muted className="mb-6">{productDisplayName(product, language)}</AppText>

      {error ? <StatePanel kind="error" title={t.somethingWrong} message={error} className="mb-4" /> : null}
      {editableLists.length === 0 ? (
        <StatePanel kind="empty" title={t.noActiveLists} message={t.noActiveListsHint} />
      ) : (
        <View>
          {editableLists.map((list) => (
            <ShoppingListCard
              key={list.id}
              list={list}
              onPress={() => router.push({
                pathname: '/list/add-item',
                params: { listId: list.id, productId: product.id },
              })}
            />
          ))}
        </View>
      )}

      <View className="mt-5">
        <PrimaryButton label={t.createList} variant="secondary" onPress={() => router.push('/list/create')} />
      </View>
    </Screen>
  );
}
