import { DEFAULT_CATEGORIES } from '@/constants/categories';
import { readLocalData } from '@/services/local/db';
import { createProduct, selectProducts } from '../repository';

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

describe('the product catalog projection', () => {
  it('returns copies so a memoized card sees an updated price', async () => {
    await readLocalData();
    const category = DEFAULT_CATEGORIES[0]!;
    const { productId } = await createProduct('local', 'local-user', {
      name: 'Rice',
      categoryId: category.id,
      defaultUnit: 'kg',
      customUnit: undefined,
    });

    const data = await readLocalData();
    const stored = data.products.find((product) => product.id === productId)!;
    const projected = selectProducts(data).find((product) => product.id === productId)!;

    expect(projected).toEqual(stored);
    expect(projected).not.toBe(stored);

    // A purchase rewrites the stored row in place; the next projection has to
    // be a different object or React.memo keeps rendering the old price.
    stored.lastKnownPriceMinor = 7_500;
    const after = selectProducts(data).find((product) => product.id === productId)!;
    expect(after).not.toBe(projected);
    expect(after.lastKnownPriceMinor).toBe(7_500);
  });
});
