import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import {
  AppText,
  Card,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SectionHeader,
  StatePanel,
} from '@/components/common';
import { productDisplayName, suggestProducts } from '@/features/products/productMatching';
import { useProducts } from '@/features/products/useProducts';
import { useMonthlyPurchases } from '@/features/purchases/useMonthlyPurchases';
import { useRecentPurchases } from '@/features/purchases/useRecentPurchases';
import { useShoppingLists } from '@/features/shopping-lists/useShoppingLists';
import { useRecentActivity } from '@/features/activity/useRecentActivity';
import { useStrings, useLanguage } from '@/hooks/useStrings';
import { unitLabel } from '@/constants/units';
import { formatDate } from '@/utils/dates';
import { formatMoney, sumMinor } from '@/utils/money';
import { usePreferencesStore } from '@/store/preferences';
import { useSessionStore } from '@/store/session';

export default function HomeScreen() {
  const t = useStrings();
  const language = useLanguage();
  const session = useSessionStore((state) => state.session);
  const currency = usePreferencesStore((state) => state.currency);
  const householdId = session?.householdId ?? null;
  const now = new Date();
  const { lists, loading: listsLoading } = useShoppingLists(householdId, 'active');
  const { purchases } = useMonthlyPurchases(householdId, now.getFullYear(), now.getMonth() + 1);
  const { purchases: recentPurchases } = useRecentPurchases(householdId, 3);
  const { entries } = useRecentActivity(householdId);
  const { products } = useProducts(householdId);
  const recentProducts = suggestProducts(products, { limit: 3, language });
  const productById = new Map(products.map((product) => [product.id, product]));
  const monthTotal = sumMinor(purchases.map((purchase) => purchase.totalPriceMinor));

  return (
    <Screen testID="home-screen">
      <ScreenHeader
        title={`${t.homeGreeting}, ${session?.displayName || t.yourName}`}
        subtitle={t.tagline}
      />

      <Card className="mb-4">
        <SectionHeader title={t.activeLists} className="mb-2" />
        <AppText variant="title" className="mt-1">
          {listsLoading ? '—' : String(lists.length)}
        </AppText>
        <AppText muted variant="caption" className="mt-1">
          {lists[0]?.name ?? t.noActiveListsHint}
        </AppText>
        <View className="mt-4">
          <PrimaryButton label={t.createList} onPress={() => router.push('/list/create')} />
        </View>
      </Card>

      <Card className="mb-4">
        <SectionHeader title={t.monthlyExpenses} className="mb-2" />
        <AppText variant="title" className="mt-1">
          {formatMoney(monthTotal, currency)}
        </AppText>
        <AppText muted variant="caption" className="mt-1">
          {purchases.length} {t.recentPurchases.toLowerCase()}
        </AppText>
      </Card>

      <Card className="mb-4">
        <SectionHeader title={t.recentPurchases} className="mb-3" />
        {recentPurchases.length === 0 ? (
          <AppText variant="caption" muted>{t.noPriceHistory}</AppText>
        ) : (
          <View className="gap-3">
            {recentPurchases.map((purchase) => (
              <View key={purchase.id} className="flex-row justify-between gap-3">
                <View className="min-w-0 flex-1">
                  <AppText variant="caption" numberOfLines={2}>
                    {(() => {
                      const product = purchase.productId ? productById.get(purchase.productId) : undefined;
                      return product ? productDisplayName(product, language) : purchase.productNameSnapshot;
                    })()}
                  </AppText>
                  <AppText variant="caption" muted>
                    {`${purchase.quantity} ${unitLabel(purchase.unit, purchase.customUnit, language)}`}
                  </AppText>
                </View>
                <AppText variant="caption" className="font-semibold">
                  {formatMoney(purchase.totalPriceMinor, currency)}
                </AppText>
              </View>
            ))}
          </View>
        )}
      </Card>

      <Card className="mb-4">
        <SectionHeader title={t.recentlyUsed} className="mb-3" />
        {recentProducts.length === 0 ? (
          <AppText variant="caption" muted>{t.noProductsHint}</AppText>
        ) : (
          <View className="gap-2">
            {recentProducts.map((product) => (
              <Pressable key={product.id} onPress={() => router.push({ pathname: '/product/[id]', params: { id: product.id } })}>
                <AppText variant="caption">{productDisplayName(product, language)}</AppText>
              </Pressable>
            ))}
          </View>
        )}
      </Card>

      <Card>
        <SectionHeader title={t.householdActivity} className="mb-3" />
        {entries.length === 0 ? (
          <StatePanel kind="empty" title={t.noActiveLists} message={t.noActiveListsHint} />
        ) : (
          <View className="gap-3">
            {entries.slice(0, 4).map((entry) => (
              <View key={entry.id} className="flex-row justify-between gap-3">
                <AppText variant="caption">{entry.action.replaceAll('_', ' ')}</AppText>
                <AppText variant="caption" muted>{formatDate(entry.createdAt)}</AppText>
              </View>
            ))}
          </View>
        )}
      </Card>
    </Screen>
  );
}
