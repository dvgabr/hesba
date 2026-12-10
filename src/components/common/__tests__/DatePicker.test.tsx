import { fireEvent, render, screen } from '@testing-library/react-native';

import { DatePicker } from '@/components/common/DatePicker';
import { formatDate, isoDateToTimestamp, localIsoDate } from '@/utils/dates';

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
// install. The picker only needs the icon names, not the glyphs.
jest.mock('@expo/vector-icons', () => {
  const Icon = () => null;
  return { Ionicons: Icon, MaterialCommunityIcons: Icon };
});

// The sheet reads the device insets for its bottom padding.
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

describe('DatePicker', () => {
  it('opens from the field and commits the chosen day', async () => {
    const onChange = jest.fn();
    await render(<DatePicker label="Due date" value="" onChange={onChange} testID="picker" />);

    expect(screen.queryByTestId('picker-sheet')).toBeNull();

    await fireEvent.press(screen.getByTestId('picker'));
    expect(screen.getByTestId('picker-sheet')).toBeTruthy();

    const today = localIsoDate();
    await fireEvent.press(screen.getByTestId(`picker-day-${today}`));
    // Picking only updates the sheet's draft.
    expect(onChange).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('picker-done'));
    expect(onChange).toHaveBeenCalledWith(today);
  });

  it('discards the draft when the sheet is cancelled', async () => {
    const onChange = jest.fn();
    await render(<DatePicker label="Payment date" value="" onChange={onChange} testID="picker" />);

    await fireEvent.press(screen.getByTestId('picker'));
    await fireEvent.press(screen.getByTestId(`picker-day-${localIsoDate()}`));
    await fireEvent.press(screen.getByText('Cancel'));

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByTestId('picker-sheet')).toBeNull();
  });

  it('clears an existing date through the sheet', async () => {
    const onChange = jest.fn();
    await render(
      <DatePicker label="Shopping date" value="2026-12-01" onChange={onChange} testID="picker" />,
    );

    await fireEvent.press(screen.getByTestId('picker'));
    await fireEvent.press(screen.getByTestId('picker-clear'));
    await fireEvent.press(screen.getByTestId('picker-done'));

    expect(onChange).toHaveBeenCalledWith('');
  });

  it('pages between months', async () => {
    await render(
      <DatePicker label="Due date" value="2026-12-15" onChange={jest.fn()} testID="picker" />,
    );

    await fireEvent.press(screen.getByTestId('picker'));
    expect(screen.getByTestId('picker-day-2026-12-15')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('picker-month-back'));
    expect(screen.getByTestId('picker-day-2026-11-30')).toBeTruthy();
  });

  it('shows the stored day instead of a raw date string', async () => {
    await render(<DatePicker label="Due date" value="2026-12-31" onChange={jest.fn()} />);

    expect(
      screen.getByText(formatDate(isoDateToTimestamp('2026-12-31'), 'en')),
    ).toBeTruthy();
  });

  it('ignores a malformed stored date', async () => {
    await render(<DatePicker label="Due date" value="2026-02-31" onChange={jest.fn()} />);

    expect(screen.queryByText('2026-02-31')).toBeNull();
    expect(screen.getByText('Choose a date')).toBeTruthy();
  });
});
