import { fireEvent, render } from '@testing-library/react-native';

import { LiveRatesPanel } from '@/components/savings/LiveRatesPanel';
import { usePreferencesStore } from '@/store/preferences';

// The Jest preset has no native AsyncStorage; the preference store only needs
// an in-memory one for this render.
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => {}),
    removeItem: jest.fn(async () => {}),
  },
}));

// Vector icons pull in expo-asset via expo-font, which the Jest preset does not
// install. The panel only needs the icon names, not the glyphs.
jest.mock('@expo/vector-icons', () => {
  const Icon = () => null;
  return { Ionicons: Icon, MaterialCommunityIcons: Icon };
});

jest.mock('@/services/remote/isagha', () => {
  const prices = {
    source: 'iSagha',
    fetchedAt: new Date('2026-12-09T06:35:45.000Z').getTime(),
    rows: [
      {
        unit: '18',
        name: 'عيار 18',
        type: 'gram',
        karat: 18,
        currency: 'EGP',
        sell: 5091.5,
        sellGap: 199.75,
        sellGapDirection: 'positive',
        buy: 5044.25,
        buyGap: 162,
        buyGapDirection: 'positive',
        change: -4.3,
        changePercent: -0.08,
      },
      {
        unit: '21',
        name: 'عيار 21',
        type: 'gram',
        karat: 21,
        currency: 'EGP',
        sell: 5940,
        sellGap: 233,
        sellGapDirection: 'positive',
        buy: 5885,
        buyGap: 189.25,
        buyGapDirection: 'positive',
        change: -5,
        changePercent: -0.08,
      },
      {
        unit: 'pound',
        name: 'جنيه ذهب',
        type: 'coin',
        karat: null,
        currency: 'EGP',
        sell: 47520,
        sellGap: 1864,
        sellGapDirection: 'positive',
        buy: 47080,
        buyGap: 1514,
        buyGapDirection: 'positive',
        change: -40,
        changePercent: -0.08,
      },
      {
        unit: 'ounce',
        name: 'أوقية الذهب',
        type: 'ounce',
        karat: null,
        currency: 'USD',
        sell: 3753.23,
        sellGap: null,
        sellGapDirection: null,
        buy: 3752.89,
        buyGap: null,
        buyGapDirection: null,
        change: -1.02,
        changePercent: -0.03,
      },
    ],
  };
  const state = { prices, status: 'ready', error: null, hydrated: true };
  return {
    subscribeIsagha: () => () => {},
    getIsaghaState: () => state,
    ensureIsagha: async () => prices,
    refreshIsagha: async () => prices,
    resetIsaghaForTests: () => {},
  };
});

jest.mock('@/services/remote/rates', () => {
  const state = { rates: null, status: 'idle', error: null, hydrated: true };
  return {
    subscribeRates: () => () => {},
    getRatesSnapshot: () => state,
    ensureRates: async () => null,
    refreshRates: async () => null,
    resetRatesForTests: () => {},
  };
});

describe('LiveRatesPanel', () => {
  beforeEach(() => {
    usePreferencesStore.setState({ liveRates: true, language: 'en' });
  });

  it('shows sell, buy, gaps and change for every market row', async () => {
    const view = await render(<LiveRatesPanel />);
    await fireEvent.press(view.getByTestId('live-rates-toggle'));

    expect(view.getByText('Egypt gold market')).toBeTruthy();
    expect(view.getByText('21K')).toBeTruthy();
    expect(view.getByText('Gold pound')).toBeTruthy();
    expect(view.getByText('Gold ounce')).toBeTruthy();

    // Sell and buy of the ounce are quoted in USD, karats in EGP.
    expect(view.getByText('EGP 5,940.00')).toBeTruthy();
    expect(view.getByText('EGP 5,885.00')).toBeTruthy();
    expect(view.getByText('$3,753.23')).toBeTruthy();
    expect(view.getByText('Gap EGP 233.00')).toBeTruthy();
    expect(view.getByText('Gap EGP 189.25')).toBeTruthy();
    expect(view.getAllByText('-0.08%')).toHaveLength(2);

    // Sell / Buy are labelled once in a header, not repeated inside every row.
    expect(view.getByTestId('market-header')).toBeTruthy();
    expect(view.getAllByText('Sell')).toHaveLength(1);
    expect(view.getAllByText('Buy')).toHaveLength(1);

    // 14, 18 and 22 are published by the market but not shown here.
    expect(view.queryByTestId('market-row-18')).toBeNull();
    expect(view.queryByTestId('market-row-14')).toBeNull();
    expect(view.queryByTestId('market-row-22')).toBeNull();
    expect(view.getByTestId('market-row-pound')).toBeTruthy();
    expect(view.getByTestId('gold-market-card')).toBeTruthy();
    expect(view.getByTestId('gold-market-refresh')).toBeTruthy();
  });

  it('disables the refresh action when live rates are turned off', async () => {
    usePreferencesStore.setState({ liveRates: false });
    const view = await render(<LiveRatesPanel />);
    await fireEvent.press(view.getByTestId('live-rates-toggle'));

    expect(view.getByTestId('gold-market-refresh').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(view.getByText('Live rates are off — turn them on in Settings.')).toBeTruthy();
  });

  it('labels the market rows in Arabic', async () => {
    usePreferencesStore.setState({ language: 'ar' });
    const view = await render(<LiveRatesPanel />);
    await fireEvent.press(view.getByTestId('live-rates-toggle'));

    expect(view.getByText('سوق الذهب المصري')).toBeTruthy();
    expect(view.getByText('عيار 21')).toBeTruthy();
    expect(view.getByText('جنيه ذهب')).toBeTruthy();
    expect(view.getByText('أوقية الذهب')).toBeTruthy();
  });
});
