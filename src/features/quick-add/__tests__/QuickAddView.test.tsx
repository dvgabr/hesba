import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { seedProductId } from '@/constants/products';
import { createProduct } from '@/features/products/repository';
import { QuickAddView } from '@/features/quick-add/QuickAddView';
import { createShoppingList, selectListItems } from '@/features/shopping-lists/repository';
import { readLocalData } from '@/services/local/db';
import { usePreferencesStore } from '@/store/preferences';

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
// report where the user came from.
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({}),
  usePathname: () => '/quick-add',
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
    SafeAreaInsetsContext: { Consumer: ({ children }: { children: (value: unknown) => unknown }) => children({ top: 0, bottom: 0, left: 0, right: 0 }) },
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    useSafeAreaFrame: () => ({ x: 0, y: 0, width: 390, height: 844 }),
  };
});

// Voice input needs a native module this test does not have; the screen is
// expected to stay usable without it.
jest.mock('expo-speech-recognition', () => ({ ExpoSpeechRecognitionModule: null }));

describe('QuickAddView', () => {
  beforeEach(() => {
    mockStore.clear();
  });

  afterEach(() => {
    usePreferencesStore.setState({ language: 'en' });
  });

  it('turns typed text into entries and saves them to the list', async () => {
    await createShoppingList('local', 'local-user', {
      name: 'Weekly shopping',
      description: undefined,
      shoppingDate: undefined,
      status: 'active',
    });

    await render(<QuickAddView />);

    const input = await screen.findByTestId('quick-add-input');
    await fireEvent.changeText(input, 'milk 2 L');

    const entry = await screen.findByTestId('quick-add-entry-0', {}, { timeout: 3000 });
    expect(entry).toBeTruthy();

    await fireEvent.press(screen.getByTestId('quick-add-submit'));

    await waitFor(async () => {
      const data = await readLocalData();
      const list = data.shoppingLists.find((candidate) => candidate.name === 'Weekly shopping');
      expect(list).toBeDefined();
      const items = selectListItems(data, list?.id ?? '');
      expect(items).toHaveLength(1);
      expect(items[0]?.productNameSnapshot.toLowerCase()).toContain('milk');
    });
  }, 20000);

  it('edits one entry in place before saving it', async () => {
    await createShoppingList('local', 'local-user', {
      name: 'Editing list',
      description: undefined,
      shoppingDate: undefined,
      status: 'active',
    });

    await render(<QuickAddView />);
    const input = await screen.findByTestId('quick-add-input');
    await fireEvent.changeText(input, 'milk 2 L');
    await screen.findByTestId('quick-add-entry-0', {}, { timeout: 3000 });

    await fireEvent.press(screen.getByTestId('quick-add-edit-0'));
    expect(screen.getByTestId('quick-add-edit-form')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('quick-add-edit-name'), 'oat milk');
    await fireEvent.changeText(screen.getByTestId('quick-add-edit-quantity'), '3');
    await fireEvent.press(screen.getByTestId('quick-add-edit-save'));

    // The form closes and the preview shows the corrected line.
    expect(screen.queryByTestId('quick-add-edit-form')).toBeNull();

    await fireEvent.press(screen.getByTestId('quick-add-submit'));

    await waitFor(async () => {
      const data = await readLocalData();
      const list = data.shoppingLists.find((candidate) => candidate.name === 'Editing list');
      const items = selectListItems(data, list?.id ?? '');
      expect(items).toHaveLength(1);
      expect(items[0]?.productNameSnapshot.toLowerCase()).toContain('oat milk');
      expect(items[0]?.quantity).toBe(3);
    });
  }, 20000);

  it('auto-corrects a close catalogue name and reports what changed', async () => {
    await createShoppingList('local', 'local-user', {
      name: 'Auto-correct list',
      description: undefined,
      shoppingDate: undefined,
      status: 'active',
    });

    await render(<QuickAddView />);
    const input = await screen.findByTestId('quick-add-input');
    await fireEvent.changeText(input, 'Tomoto 2 kg 50');

    await screen.findByTestId('quick-add-entry-0', {}, { timeout: 3000 });
    expect(screen.getByTestId('quick-add-corrected-0')).toBeTruthy();
    expect(screen.getByText('Tomato')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('quick-add-submit'));

    await waitFor(async () => {
      const data = await readLocalData();
      const list = data.shoppingLists.find((candidate) => candidate.name === 'Auto-correct list');
      const items = selectListItems(data, list?.id ?? '');
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({
        productId: seedProductId('Tomato'),
        productNameSnapshot: 'Tomato',
      });
    });
  }, 20000);

  it('auto-corrects common Arabic synonym spellings to the catalogue name', async () => {
    await createShoppingList('local', 'local-user', {
      name: 'Synonym correction list',
      description: undefined,
      shoppingDate: undefined,
      status: 'active',
    });

    await render(<QuickAddView />);
    const input = await screen.findByTestId('quick-add-input');
    await fireEvent.changeText(input, 'لمون 2 kg 50');

    await screen.findByTestId('quick-add-entry-0', {}, { timeout: 3000 });
    expect(screen.getByTestId('quick-add-corrected-0')).toBeTruthy();
    expect(screen.getByText('ليمون')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('quick-add-submit'));

    await waitFor(async () => {
      const data = await readLocalData();
      const list = data.shoppingLists.find((candidate) => candidate.name === 'Synonym correction list');
      const items = selectListItems(data, list?.id ?? '');
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({
        productId: seedProductId('Lemon'),
        productNameSnapshot: 'ليمون',
      });
    });
  }, 20000);

  it('matches a product by its manually entered other name', async () => {
    await createShoppingList('local', 'local-user', {
      name: 'Manual synonym list',
      description: undefined,
      shoppingDate: undefined,
      status: 'active',
    });
    const custom = await createProduct('local', 'local-user', {
      name: 'Special Tea',
      nameEn: 'Special Tea',
      nameAr: 'شاي خاص',
      synonyms: ['شايتي'],
      categoryId: 'groceries',
      defaultUnit: 'box',
      customUnit: undefined,
    });

    await render(<QuickAddView />);
    const input = await screen.findByTestId('quick-add-input');
    await fireEvent.changeText(input, 'شايتي 2');

    await screen.findByTestId('quick-add-entry-0', {}, { timeout: 3000 });
    expect(screen.getByTestId('quick-add-corrected-0')).toBeTruthy();
    expect(screen.getByText('شاي خاص')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('quick-add-submit'));

    await waitFor(async () => {
      const data = await readLocalData();
      const list = data.shoppingLists.find((candidate) => candidate.name === 'Manual synonym list');
      const items = selectListItems(data, list?.id ?? '');
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({
        productId: custom.productId,
        productNameSnapshot: 'شاي خاص',
      });
    });
  }, 20000);

  it('writes the suggested item unit in the active app language', async () => {
    await createShoppingList('local', 'local-user', {
      name: 'Arabic auto-correct list',
      description: undefined,
      shoppingDate: undefined,
      status: 'active',
    });
    usePreferencesStore.setState({ language: 'ar' });

    await render(<QuickAddView />);
    const input = await screen.findByTestId('quick-add-input');
    await fireEvent.changeText(input, '٢ كيلو طماط');

    const suggestion = await screen.findByTestId(
      'quick-add-suggestion-seed-tomato',
      {},
      { timeout: 3000 },
    );
    await fireEvent.press(suggestion);

    expect(screen.getByTestId('quick-add-input').props.value).toBe('2 كيلو طماطم');
  }, 20000);

  it('autocompletes the product name in the fields mode', async () => {
    await createShoppingList('local', 'local-user', {
      name: 'Fields list',
      description: undefined,
      shoppingDate: undefined,
      status: 'active',
    });

    await render(<QuickAddView />);
    await screen.findByTestId('quick-add-mode');
    await fireEvent.press(screen.getByText('Fields'));

    const nameInput = await screen.findByTestId('quick-add-structured-name');
    await fireEvent.changeText(nameInput, 'Tom');
    const suggestion = await screen.findByTestId(
      'quick-add-suggestion-seed-tomato',
      {},
      { timeout: 3000 },
    );
    await fireEvent.press(suggestion);

    expect(screen.getByTestId('quick-add-structured-name').props.value).toBe('Tomato');
    expect(screen.getByTestId('quick-add-structured-category').props.value).toBe('Vegetables');
  }, 20000);

  it('auto-fills and suggests the category in the fields mode', async () => {
    await createShoppingList('local', 'local-user', {
      name: 'Category fields list',
      description: undefined,
      shoppingDate: undefined,
      status: 'active',
    });

    await render(<QuickAddView />);
    await screen.findByTestId('quick-add-mode');
    await fireEvent.press(screen.getByText('Fields'));

    const nameInput = await screen.findByTestId('quick-add-structured-name');
    await fireEvent.changeText(nameInput, 'Tomato');
    expect(screen.getByTestId('quick-add-structured-category').props.value).toBe('Vegetables');

    await fireEvent.changeText(screen.getByTestId('quick-add-structured-category'), 'Dai');
    const categorySuggestion = await screen.findByTestId(
      'quick-add-category-suggestion-dairy',
      {},
      { timeout: 3000 },
    );
    await fireEvent.press(categorySuggestion);

    expect(screen.getByTestId('quick-add-structured-category').props.value).toBe(
      'Dairy & Eggs',
    );
  }, 20000);

  it('autocompletes the product name while editing a preview row', async () => {
    await createShoppingList('local', 'local-user', {
      name: 'Edit suggestion list',
      description: undefined,
      shoppingDate: undefined,
      status: 'active',
    });

    await render(<QuickAddView />);
    const input = await screen.findByTestId('quick-add-input');
    await fireEvent.changeText(input, 'milk 2 L');
    await screen.findByTestId('quick-add-entry-0', {}, { timeout: 3000 });

    await fireEvent.press(screen.getByTestId('quick-add-edit-0'));
    await fireEvent.changeText(screen.getByTestId('quick-add-edit-name'), 'Tom');
    const suggestion = await screen.findByTestId(
      'quick-add-suggestion-seed-tomato',
      {},
      { timeout: 3000 },
    );
    await fireEvent.press(suggestion);

    expect(screen.getByTestId('quick-add-edit-name').props.value).toBe('Tomato');
    expect(screen.getByTestId('quick-add-edit-category').props.value).toBe('Vegetables');
  }, 20000);

  it('suggests and auto-fills the category while editing a preview row', async () => {
    await createShoppingList('local', 'local-user', {
      name: 'Edit category list',
      description: undefined,
      shoppingDate: undefined,
      status: 'active',
    });

    await render(<QuickAddView />);
    const input = await screen.findByTestId('quick-add-input');
    await fireEvent.changeText(input, 'milk 2 L');
    await screen.findByTestId('quick-add-entry-0', {}, { timeout: 3000 });

    await fireEvent.press(screen.getByTestId('quick-add-edit-0'));
    expect(screen.getByTestId('quick-add-edit-category').props.value).toBe('Dairy & Eggs');

    await fireEvent.changeText(screen.getByTestId('quick-add-edit-name'), 'Tomato');
    expect(screen.getByTestId('quick-add-edit-category').props.value).toBe('Vegetables');

    await fireEvent.changeText(screen.getByTestId('quick-add-edit-category'), 'Bak');
    const suggestion = await screen.findByTestId(
      'quick-add-category-suggestion-bakery',
      {},
      { timeout: 3000 },
    );
    await fireEvent.press(suggestion);
    expect(screen.getByTestId('quick-add-edit-category').props.value).toBe('Bakery');
  }, 20000);

  it('keeps the submit button disabled while there is nothing to add', async () => {
    await createShoppingList('local', 'local-user', {
      name: 'Empty list',
      description: undefined,
      shoppingDate: undefined,
      status: 'active',
    });

    const before = (await readLocalData()).items.length;

    await render(<QuickAddView />);
    const submit = await screen.findByTestId('quick-add-submit');
    await fireEvent.press(submit);

    const data = await readLocalData();
    expect(data.items).toHaveLength(before);
  }, 20000);
});
