import { render, screen } from '@testing-library/react-native';

import {
  HomeCategoryWidget,
  HomeDuesWidget,
  HomeSpendingTrend,
} from '@/components/home';
import type { Due } from '@/types';

// The preference store persists through AsyncStorage, which the Jest preset
// does not install natively.
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => {}),
    removeItem: jest.fn(async () => {}),
  },
}));

// Icons pull in expo-font through expo-asset; the widgets only need names.
jest.mock('@expo/vector-icons', () => {
  const Icon = () => null;
  return { Ionicons: Icon, MaterialCommunityIcons: Icon };
});

const FAR_FUTURE = '2099-01-01';

function due(
  overrides: Partial<Due> & Pick<Due, 'id' | 'type' | 'person' | 'amountMinor'>,
): Due {
  return {
    householdId: 'local-household',
    category: 'debt',
    payments: [],
    createdBy: 'local-user',
    updatedBy: 'local-user',
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  };
}

describe('HomeDuesWidget', () => {
  it('stays out of the way when nothing is owed', async () => {
    await render(
      <HomeDuesWidget
        dues={[
          due({ id: 'in', type: 'receivable', person: 'Employer', amountMinor: 900_000 }),
        ]}
        onOpenDue={jest.fn()}
        onViewAll={jest.fn()}
      />,
    );

    expect(screen.queryByText('Upcoming payments')).toBeNull();
  });

  it('lists open payables and totals what is still owed', async () => {
    await render(
      <HomeDuesWidget
        dues={[
          due({
            id: 'landlord',
            type: 'payable',
            person: 'Landlord',
            amountMinor: 100_000,
            dueDate: FAR_FUTURE,
            payments: [{ id: 'p1', amountMinor: 25_000, paidAt: 1, createdAt: 1 }],
          }),
          due({
            id: 'shop',
            type: 'payable',
            person: 'Shop',
            amountMinor: 50_000,
            dueDate: FAR_FUTURE,
          }),
        ]}
        onOpenDue={jest.fn()}
        onViewAll={jest.fn()}
      />,
    );

    expect(screen.getByText('Upcoming payments')).toBeTruthy();
    expect(screen.getByTestId('home-due-landlord')).toBeTruthy();
    expect(screen.getByTestId('home-due-shop')).toBeTruthy();
    // 75,000 + 50,000 remaining, formatted for the default currency.
    expect(screen.getByText('EGP 1,250.00')).toBeTruthy();
  });
});

describe('HomeCategoryWidget', () => {
  it('explains an empty month instead of drawing empty bars', async () => {
    await render(<HomeCategoryWidget rows={[]} totalMinor={0} onViewAll={jest.fn()} />);

    expect(screen.getByText('No purchases this month yet.')).toBeTruthy();
  });

  it('shows each category with its share of the month', async () => {
    await render(
      <HomeCategoryWidget
        rows={[
          { key: 'veg', name: 'Vegetables', totalMinor: 3_000, color: '#2C8A6B' },
          { key: 'meat', name: 'Meat', totalMinor: 1_000, color: '#C03A36' },
        ]}
        totalMinor={4_000}
        onViewAll={jest.fn()}
      />,
    );

    expect(screen.getByTestId('home-category-veg')).toBeTruthy();
    expect(screen.getByText('75%')).toBeTruthy();
    expect(screen.getByText('25%')).toBeTruthy();
  });
});

describe('HomeSpendingTrend', () => {
  it('renders one bar per month in the window', async () => {
    await render(
      <HomeSpendingTrend
        points={[
          { key: '2026-11', year: 2026, month: 11, totalMinor: 10_000 },
          { key: '2026-12', year: 2026, month: 12, totalMinor: 5_000 },
        ]}
        onViewAll={jest.fn()}
      />,
    );

    expect(screen.getByTestId('home-trend-bars')).toBeTruthy();
    expect(screen.getByTestId('home-trend-2026-11')).toBeTruthy();
    expect(screen.getByTestId('home-trend-2026-12')).toBeTruthy();
  });

  it('falls back to an empty state when the window has no spend', async () => {
    await render(
      <HomeSpendingTrend
        points={[{ key: '2026-12', year: 2026, month: 12, totalMinor: 0 }]}
        onViewAll={jest.fn()}
      />,
    );

    expect(screen.getByText('No spending in the last six months.')).toBeTruthy();
  });
});
