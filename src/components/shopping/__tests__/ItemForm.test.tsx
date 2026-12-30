import { useState } from 'react';
import { Text } from 'react-native';

import { fireEvent, render, screen } from '@testing-library/react-native';

import { ItemForm } from '../ItemForm';
import { DEFAULT_CATEGORIES } from '@/constants/categories';
import type { Category } from '@/types';
import type { ItemFormValues } from '@/utils/validation';
import type { NoteMode } from '@/utils/noteImages';

const categories: Category[] = DEFAULT_CATEGORIES.map((category, index) => ({
  id: category.id,
  householdId: 'local-household',
  name: category.name,
  nameEn: category.name,
  nameAr: category.nameAr,
  icon: category.icon,
  color: category.color,
  isActive: true,
  isDefault: true,
  createdAt: 1_800_000_000_000 + index,
  updatedAt: 1_800_000_000_000 + index,
}));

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

const initialValues: ItemFormValues = {
  productId: undefined,
  productNameSnapshot: 'Rice',
  quantity: 1,
  unit: 'kg',
  customUnit: undefined,
  categoryId: DEFAULT_CATEGORIES[0]!.id,
  notes: undefined,
};

function NoteModeHarness({ initialMode = 'text' }: { initialMode?: NoteMode }) {
  const [noteMode, setNoteMode] = useState<NoteMode>(initialMode);
  return (
    <ItemForm
      categories={categories}
      initialValues={initialValues}
      submitting={false}
      error={null}
      onSubmit={() => {}}
      onCancel={() => {}}
      noteMode={noteMode}
      onNoteModeChange={setNoteMode}
      noteImages={<Text testID="note-images-slot">picture picker</Text>}
    />
  );
}

describe('ItemForm note options', () => {
  it('switches between the text note field and the picture picker', async () => {
    await render(<NoteModeHarness />);

    expect(screen.getByTestId('notes-input')).toBeTruthy();
    expect(screen.queryByTestId('note-images-slot')).toBeNull();

    await fireEvent.press(screen.getByText('Image'));

    expect(screen.queryByTestId('notes-input')).toBeNull();
    expect(screen.getByTestId('note-images-slot')).toBeTruthy();

    await fireEvent.press(screen.getByText('Text'));

    expect(screen.getByTestId('notes-input')).toBeTruthy();
    expect(screen.queryByTestId('note-images-slot')).toBeNull();
  });

  it('keeps both editors on the edit form, which has no note mode control', async () => {
    await render(
      <ItemForm
        categories={categories}
        initialValues={initialValues}
        isEditing
        submitting={false}
        error={null}
        onSubmit={() => {}}
        onCancel={() => {}}
        noteImages={<Text testID="note-images-slot">picture editor</Text>}
      />,
    );

    expect(screen.getByTestId('notes-input')).toBeTruthy();
    expect(screen.getByTestId('note-images-slot')).toBeTruthy();
    expect(screen.queryByTestId('note-mode-picker')).toBeNull();
  });
});
