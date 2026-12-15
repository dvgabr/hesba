import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import ZakatSettingsScreen from '@/app/(tabs)/zakat/settings';
import { updateZakatProfile } from '@/features/zakat/repository';
import { readLocalData } from '@/services/local/db';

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

// The screen is rendered without a navigator: the router hooks only need to
// report where the user is.
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({}),
  usePathname: () => '/zakat/settings',
  useSegments: () => ['(tabs)'],
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('@expo/vector-icons', () => {
  const Icon = () => null;
  return { Ionicons: Icon, MaterialCommunityIcons: Icon };
});

// NativeWind wraps SafeAreaView and reads its displayName, so the mock has to
// be a real component rather than a bare fragment.
jest.mock('react-native-safe-area-context', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
    SafeAreaView: View,
    SafeAreaInsetsContext: {
      Consumer: ({ children }: { children: (value: unknown) => unknown }) =>
        children({ top: 0, bottom: 0, left: 0, right: 0 }),
    },
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    useSafeAreaFrame: () => ({ x: 0, y: 0, width: 390, height: 844 }),
  };
});

/**
 * The screen is one form over the stored profile: it has to show every stored
 * setting, and saving must write exactly what the owner changed without
 * touching the rest.
 */
describe('Zakat settings screen', () => {
  it('shows every stored setting and saves the edited ones', async () => {
    mockStore.clear();
    await updateZakatProfile('local-user', {
      goldPricePerGramMinor: 500_000,
      silverPricePerGramMinor: 5_000,
      hawlStartDate: '2026-02-14',
    });

    await render(<ZakatSettingsScreen />);

    const gold = await screen.findByTestId('zakat-settings-gold-price');
    expect(gold.props.value).toBe('5000.00');

    // Every section of the stored profile is on the one screen.
    expect(screen.getByText('Scheduling')).toBeTruthy();
    expect(screen.getByText('Metal prices')).toBeTruthy();
    expect(screen.getByText('Nisab')).toBeTruthy();
    expect(screen.getByText('Methodology')).toBeTruthy();
    expect(screen.getByText('Scheduling method')).toBeTruthy();
    expect(screen.getByText('Liabilities deducted')).toBeTruthy();
    expect(screen.getByText('Hawl continuity')).toBeTruthy();
    expect(screen.getByText('Zakat rate')).toBeTruthy();

    await fireEvent.changeText(gold, '5123.45');
    await fireEvent.changeText(screen.getByTestId('zakat-settings-silver-grams'), '612.36');

    await fireEvent.press(screen.getByTestId('zakat-settings-standard-row'));
    await fireEvent.press(screen.getByText('Gold Nisab'));

    await fireEvent.press(screen.getByTestId('save-zakat-settings-button'));

    await waitFor(async () => {
      const data = await readLocalData();
      const profile = data.zakat[0]?.profile;
      expect(profile?.goldPricePerGramMinor).toBe(512_345);
      expect(profile?.silverPricePerGramMinor).toBe(5_000);
      expect(profile?.policy.nisabStandard).toBe('gold');
      expect(profile?.policy.nisabSilverGrams).toBe(612.36);
      expect(profile?.policy.nisabGoldGrams).toBe(85);
      expect(profile?.policy.rateBasisPoints).toBe(250);
      // The untouched fields keep their stored values.
      expect(profile?.hawlStartDate).toBe('2026-02-14');
      expect(profile?.schedulingMode).toBe('dynamic');
      expect(profile?.pricesSource).toBe('manual');
    });
  }, 20000);
});
