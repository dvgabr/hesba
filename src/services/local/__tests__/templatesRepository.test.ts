import {
  addListItem,
  createListFromTemplate,
  createShoppingList,
  deleteTemplate,
  saveListAsTemplate,
  selectShoppingLists,
  selectTemplates,
} from '@/features/shopping-lists/repository';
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

describe('list templates', () => {
  beforeEach(() => {
    mockStore.clear();
  });

  async function seedList(): Promise<string> {
    const listId = await createShoppingList('local', 'local-user', {
      name: 'Weekly groceries',
      description: undefined,
      shoppingDate: undefined,
      status: 'active',
    });
    await addListItem('local', listId, 'local-user', {
      productId: undefined,
      productNameSnapshot: 'Milk',
      quantity: 2,
      unit: 'L',
      customUnit: undefined,
      categoryId: 'groceries',
      notes: undefined,
    });
    return listId;
  }

  it('keeps a saved template out of the lists and copies the items', async () => {
    const listId = await seedList();
    const templateId = await saveListAsTemplate(listId, 'weekly', 'local-user');

    const data = await readLocalData();
    expect(selectShoppingLists(data).some((list) => list.id === templateId)).toBe(false);
    const template = selectTemplates(data).find((candidate) => candidate.id === templateId);
    expect(template?.templateItems).toEqual([
      { productName: 'Milk', quantity: 2, unit: 'L', categoryId: 'groceries' },
    ]);
    expect(template?.templateRepeat).toBe('weekly');
    expect(template?.templateNextDate).toBeDefined();
  });

  it('makes a real list from a template and moves the next date on', async () => {
    const listId = await seedList();
    const templateId = await saveListAsTemplate(listId, 'weekly', 'local-user');

    const madeId = await createListFromTemplate(templateId, 'local-user', '2026-03-02');
    const data = await readLocalData();

    const made = data.shoppingLists.find((list) => list.id === madeId);
    expect(made?.status).toBe('active');
    expect(made?.shoppingDate).toBe('2026-03-02');
    expect(made?.itemCount).toBe(1);
    expect(data.items.filter((item) => item.listId === madeId)).toHaveLength(1);

    const template = data.shoppingLists.find((list) => list.id === templateId);
    expect(template?.templateNextDate).toBe('2026-03-09');
  });

  it('leaves the lists it made when the template is deleted', async () => {
    const listId = await seedList();
    const templateId = await saveListAsTemplate(listId, 'manual', 'local-user');
    const madeId = await createListFromTemplate(templateId, 'local-user', '2026-03-02');

    await deleteTemplate(templateId);
    const data = await readLocalData();
    expect(selectTemplates(data).some((candidate) => candidate.id === templateId)).toBe(false);
    expect(data.shoppingLists.some((list) => list.id === madeId)).toBe(true);
    expect(data.items.some((item) => item.listId === madeId)).toBe(true);
  });
});
