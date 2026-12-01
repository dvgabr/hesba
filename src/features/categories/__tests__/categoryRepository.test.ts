import { createProduct } from '@/features/products/repository';
import { readLocalData } from '@/services/local/db';
import { createCategory, deleteCategory, updateCategory } from '@/features/categories/repository';

const mockStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStore.set(key, value);
    }),
  },
}));

describe('category repository', () => {
  it('creates, updates and deletes a custom category', async () => {
    const created = await createCategory({ name: 'Pet supplies', icon: 'paw', color: '#123456' });
    expect(created.isDefault).toBe(false);
    expect(created.isActive).toBe(true);

    await updateCategory(created.id, { name: 'Pets', icon: 'paw', color: '#654321' });
    const afterUpdate = await readLocalData();
    const updated = afterUpdate.categories.find((category) => category.id === created.id);
    expect(updated?.name).toBe('Pets');
    expect(updated?.color).toBe('#654321');

    await deleteCategory(created.id);
    const afterDelete = await readLocalData();
    expect(afterDelete.categories.some((category) => category.id === created.id)).toBe(false);
  });

  it('refuses to delete a category used by a product', async () => {
    const category = await createCategory({ name: 'Garden', icon: 'carrot', color: '#224466' });
    await createProduct('local', 'local-user', {
      name: 'Seeds',
      categoryId: category.id,
      defaultUnit: 'pack',
      customUnit: undefined,
    });

    await expect(deleteCategory(category.id)).rejects.toThrow('used by products');
  });
});
