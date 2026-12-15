import { act, render, screen, waitFor } from '@testing-library/react-native';

import { ShoppingListCard } from '../ShoppingListCard';
import { DEFAULT_CATEGORIES } from '@/constants/categories';
import { createPurchaseIntent } from '@/features/purchases/repository';
import { createProduct } from '@/features/products/repository';
import { addListItem, createShoppingList } from '@/features/shopping-lists/repository';
import { useShoppingLists } from '@/features/shopping-lists/useShoppingLists';
import { readLocalData } from '@/services/local/db';
import type { ShoppingList } from '@/types';

const mockStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
    getAllKeys: jest.fn(async () => [...mockStore.keys()]),
    multiRemove: jest.fn(async (keys: string[]) => {
      keys.forEach((key) => mockStore.delete(key));
    }),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStore.set(key, value);
    }),
  },
}));

jest.mock('@expo/vector-icons', () => {
  const Icon = () => null;
  return { Ionicons: Icon, MaterialCommunityIcons: Icon };
});

const noop = (_list: ShoppingList) => {};

/** The active-lists section of the home screen. */
function HomeLists() {
  const { lists } = useShoppingLists('local', 'active');
  return (
    <>
      {lists.map((list) => (
        <ShoppingListCard key={list.id} list={list} onPress={noop} />
      ))}
    </>
  );
}

describe('active lists on the home screen', () => {
  it('updates when the items are bought on the list screen', async () => {
    const householdId = 'local';
    const uid = 'local-user';
    const category = DEFAULT_CATEGORIES[0]!;
    await readLocalData();

    const listId = await createShoppingList(householdId, uid, {
      name: 'Weekly',
      description: undefined,
      shoppingDate: undefined,
      status: 'active',
    });
    const { productId } = await createProduct(householdId, uid, {
      name: 'Rice',
      categoryId: category.id,
      defaultUnit: 'kg',
      customUnit: undefined,
    });

    const itemIds: string[] = [];
    for (let index = 0; index < 3; index += 1) {
      itemIds.push(
        await addListItem(householdId, listId, uid, {
          productId,
          productNameSnapshot: 'Rice',
          quantity: 1,
          unit: 'kg',
          customUnit: undefined,
          categoryId: category.id,
          notes: undefined,
        }),
      );
    }

    await render(<HomeLists />);
    await waitFor(() => expect(screen.getByText(/0 \/ 3/)).toBeTruthy());

    await act(async () => {
      for (const itemId of itemIds) {
        const item = (await readLocalData()).items.find((row) => row.id === itemId)!;
        await createPurchaseIntent(householdId, uid, {
          listId,
          item,
          values: {
            outcome: 'purchased',
            quantity: 1,
            unitPrice: 5_000,
            totalPrice: 5_000,
            storeName: undefined,
            notes: undefined,
          },
        });
      }
    });

    // The card is memoized; a row the store updated in place must still reach it.
    await waitFor(() => expect(screen.getByText(/3 \/ 3/)).toBeTruthy());
    expect(screen.getByText(/150/)).toBeTruthy();
  });
});
