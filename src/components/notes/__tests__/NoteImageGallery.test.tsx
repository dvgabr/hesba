import { fireEvent, render, screen } from '@testing-library/react-native';

import { NoteImageGallery } from '../NoteImageGallery';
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

const image: NoteImage = {
  id: 'image-1',
  fileName: 'image-1.jpg',
  width: 800,
  height: 600,
  createdAt: 1_800_000_000_000,
  createdBy: 'local-user',
};

describe('NoteImageGallery', () => {
  it('renders nothing when the note has no pictures', async () => {
    const { toJSON } = await render(<NoteImageGallery images={[]} />);
    expect(toJSON()).toBeNull();
  });

  it('opens a picture full screen with zoom and closes it again', async () => {
    await render(<NoteImageGallery images={[image]} testID="gallery" />);

    expect(screen.getByTestId('gallery')).toBeTruthy();
    expect(screen.queryByTestId('note-image-viewer-image')).toBeNull();

    await fireEvent.press(screen.getByLabelText('View picture'));

    expect(screen.getByTestId('note-image-viewer-image')).toBeTruthy();
    expect(screen.getByText('Pinch or double-tap to zoom')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('close-note-image'));
    expect(screen.queryByTestId('note-image-viewer-image')).toBeNull();
  });

  it('asks the owner to remove a picture from the tile', async () => {
    const onRemove = jest.fn();
    await render(<NoteImageGallery images={[image]} onRemove={onRemove} />);

    await fireEvent.press(screen.getByTestId(`remove-note-image-${image.id}`));
    expect(onRemove).toHaveBeenCalledWith(image.id);
  });

  it('uses a supplied press handler instead of the built-in viewer', async () => {
    const onPress = jest.fn();
    await render(<NoteImageGallery images={[image]} onPress={onPress} />);

    await fireEvent.press(screen.getByLabelText('View picture'));
    expect(onPress).toHaveBeenCalledWith(0);
    expect(screen.queryByTestId('note-image-viewer-image')).toBeNull();
  });
});
