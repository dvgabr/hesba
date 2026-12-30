import { fireEvent, render, screen } from '@testing-library/react-native';

import { NoteImagesPicker } from '../NoteImagesPicker';
import type { NoteImage } from '@/types';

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

jest.mock('@/services/local/noteImages', () => ({
  noteImageUri: (fileName: string) => `file:///documents/note-images/${fileName}`,
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const image: NoteImage = {
  id: 'image-1',
  fileName: 'image-1.jpg',
  width: 800,
  height: 600,
  createdAt: 1_800_000_000_000,
  createdBy: 'local-user',
};

describe('NoteImagesPicker', () => {
  it('offers camera and library choices through the action sheet', async () => {
    const onAdd = jest.fn();
    await render(
      <NoteImagesPicker images={[]} onAdd={onAdd} onRemove={jest.fn()} />,
    );

    await fireEvent.press(screen.getByTestId('add-note-image-button'));
    expect(screen.getByTestId('note-image-sheet')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('note-image-library'));
    expect(onAdd).toHaveBeenCalledWith('library');

    await fireEvent.press(screen.getByTestId('add-note-image-button'));
    await fireEvent.press(screen.getByTestId('note-image-camera'));
    expect(onAdd).toHaveBeenCalledWith('camera');
  });

  it('removes a picture only after the confirmation sheet is accepted', async () => {
    const onRemove = jest.fn();
    await render(
      <NoteImagesPicker images={[image]} onAdd={jest.fn()} onRemove={onRemove} />,
    );

    await fireEvent.press(screen.getByTestId(`remove-note-image-${image.id}`));
    expect(screen.getByTestId('confirm-remove-note-image')).toBeTruthy();
    expect(onRemove).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('confirm-sheet-action'));
    expect(onRemove).toHaveBeenCalledWith(image.id);
  });
});
