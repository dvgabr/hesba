/**
 * The catalogue product's one picture: stored with the product (so it survives
 * a restart), replaced without leaving the old file behind, and deleted with the
 * product.
 */
import { DEFAULT_CATEGORIES } from '@/constants/categories';
import { resetSqlite } from '@/test-utils/sqlite';
import { referencedNoteImageFiles } from '@/utils/noteImages';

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

type Modules = {
  db: typeof import('@/services/local/db');
  products: typeof import('@/features/products/repository');
};

function load(): Modules {
  jest.resetModules();
  /* eslint-disable @typescript-eslint/no-require-imports */
  const modules: Modules = {
    db: require('@/services/local/db') as Modules['db'],
    products: require('@/features/products/repository') as Modules['products'],
  };
  /* eslint-enable @typescript-eslint/no-require-imports */
  return modules;
}

const H = 'local';
const U = 'local-user';
const category = DEFAULT_CATEGORIES[0]!;
let counter = 0;

describe('product picture', () => {
  let app: Modules;

  beforeEach(() => {
    mockStore.clear();
    resetSqlite();
    app = load();
  });

  async function seedProduct() {
    counter += 1;
    const { productId } = await app.products.createProduct(H, U, {
      name: `Rice ${counter}`,
      categoryId: category.id,
      defaultUnit: 'kg',
      customUnit: undefined,
    });
    return productId;
  }

  async function stored(productId: string) {
    const data = await app.db.readLocalData();
    return data.products.find((row) => row.id === productId);
  }

  it('keeps the picture on the product across a restart', async () => {
    const productId = await seedProduct();
    await app.products.setProductImage(H, U, productId, 'picture-1.jpg');

    const restarted = load();
    const product = (await restarted.db.readLocalData()).products.find((row) => row.id === productId);

    expect(product?.imageFileName).toBe('picture-1.jpg');
  });

  it('reports the previous file when the picture is replaced', async () => {
    const productId = await seedProduct();
    await app.products.setProductImage(H, U, productId, 'picture-1.jpg');

    const previous = await app.products.setProductImage(H, U, productId, 'picture-2.jpg');

    expect(previous).toBe('picture-1.jpg');
    expect((await stored(productId))?.imageFileName).toBe('picture-2.jpg');
  });

  it('clears the picture and reports the file to delete', async () => {
    const productId = await seedProduct();
    await app.products.setProductImage(H, U, productId, 'picture-1.jpg');

    const previous = await app.products.setProductImage(H, U, productId, null);

    expect(previous).toBe('picture-1.jpg');
    expect((await stored(productId))?.imageFileName).toBeUndefined();
  });

  it('refuses a picture for a product that no longer exists', async () => {
    await expect(
      app.products.setProductImage(H, U, 'missing-product', 'picture-1.jpg'),
    ).rejects.toThrow(/no longer exists/i);
  });

  it('deletes the picture with the product and reports its file', async () => {
    const productId = await seedProduct();
    await app.products.setProductImage(H, U, productId, 'picture-1.jpg');

    const result = await app.products.deleteProduct(H, U, productId);

    expect(result.removedProductImage).toBe('picture-1.jpg');
    expect(await stored(productId)).toBeUndefined();
    const data = await app.db.readLocalData();
    expect(referencedNoteImageFiles(data).has('picture-1.jpg')).toBe(false);
  });
});
