import { fireEvent, render, screen } from '@testing-library/react-native';

import { UndoPurchaseSheet } from '../UndoPurchaseSheet';
import type { ShoppingListItem } from '@/types';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => {}),
    removeItem: jest.fn(async () => {}),
  },
}));

jest.mock('@expo/vector-icons', () => {
  const Icon = () => null;
  return { Ionicons: Icon, MaterialCommunityIcons: Icon };
});

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const purchasedItem: ShoppingListItem = {
  id: 'item-1',
  householdId: 'local',
  listId: 'list-1',
  productId: 'product-1',
  productNameSnapshot: 'Rice',
  quantity: 2,
  unit: 'kg',
  categoryId: 'groceries',
  status: 'purchased',
  addedBy: 'local-user',
  addedAt: 1,
  updatedAt: 2,
  updatedBy: 'local-user',
  purchaseId: 'purchase-1',
  actualQuantity: 2,
  actualPriceMinor: 100_000,
  actualUnitPriceMinor: 50_000,
  storeName: 'Metro',
  purchasedAt: 2,
};

describe('UndoPurchaseSheet', () => {
  it('shows the purchase being undone and confirms only on the action button', async () => {
    const onConfirm = jest.fn();
    const onClose = jest.fn();
    await render(
      <UndoPurchaseSheet
        visible
        item={purchasedItem}
        onConfirm={onConfirm}
        onClose={onClose}
      />,
    );

    expect(screen.getByTestId('undo-purchase-sheet')).toBeTruthy();
    expect(screen.getByTestId('undo-purchase-summary')).toBeTruthy();
    expect(screen.getByText('Rice')).toBeTruthy();
    expect(screen.getByText('Metro')).toBeTruthy();
    expect(onConfirm).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('confirm-undo-purchase-action'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('shows a failed undo inline without closing the sheet', async () => {
    await render(
      <UndoPurchaseSheet
        visible
        item={purchasedItem}
        error="This list is locked."
        onConfirm={jest.fn()}
        onClose={jest.fn()}
      />,
    );

    expect(screen.getByTestId('undo-purchase-error')).toBeTruthy();
    expect(screen.getByText('This list is locked.')).toBeTruthy();
  });

  it('explains the unavailable mark instead of a purchase price', async () => {
    await render(
      <UndoPurchaseSheet
        visible
        item={{
          ...purchasedItem,
          status: 'unavailable',
          purchaseId: undefined,
          actualQuantity: 0,
          actualPriceMinor: 0,
          actualUnitPriceMinor: undefined,
          storeName: undefined,
          purchasedAt: undefined,
        }}
        onConfirm={jest.fn()}
        onClose={jest.fn()}
      />,
    );

    expect(screen.getByText(/unavailable mark/i)).toBeTruthy();
    expect(screen.queryByText('Metro')).toBeNull();
  });
});
