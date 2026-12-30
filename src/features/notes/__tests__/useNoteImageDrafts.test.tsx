import { act, render } from '@testing-library/react-native';

import { deleteNoteImageFiles, storeNoteImage } from '@/services/local/noteImages';
import { useNoteImageDrafts, type NoteImageDrafts } from '../useNoteImageDrafts';
import { pickNoteImage } from '../pickNoteImage';
import type { NoteImage } from '@/types';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => {}),
    removeItem: jest.fn(async () => {}),
  },
}));

jest.mock('@/services/local/noteImages', () => ({
  storeNoteImage: jest.fn(),
  deleteNoteImageFiles: jest.fn(),
}));

jest.mock('../pickNoteImage', () => ({
  pickNoteImage: jest.fn(),
}));

const mockStore = storeNoteImage as jest.MockedFunction<typeof storeNoteImage>;
const mockDelete = deleteNoteImageFiles as jest.MockedFunction<typeof deleteNoteImageFiles>;
const mockPick = pickNoteImage as jest.MockedFunction<typeof pickNoteImage>;

const existing: NoteImage = {
  id: 'existing-1',
  fileName: 'existing-1.jpg',
  width: 800,
  height: 600,
  createdAt: 1_800_000_000_000,
  createdBy: 'local-user',
};

async function setup(initialImages: readonly NoteImage[] = []) {
  let latest: NoteImageDrafts | null = null;
  function Harness() {
    latest = useNoteImageDrafts(initialImages);
    return null;
  }
  const { unmount } = await render(<Harness />);
  return {
    current: () => {
      if (!latest) throw new Error('hook not rendered');
      return latest;
    },
    unmount,
  };
}

describe('useNoteImageDrafts', () => {
  beforeEach(() => {
    mockStore.mockReset();
    mockDelete.mockReset();
    mockPick.mockReset();
    mockPick.mockResolvedValue({
      uri: 'file:///tmp/picked.jpg',
      width: 1200,
      height: 900,
      mimeType: 'image/jpeg',
      file: undefined,
      fileName: 'picked.jpg',
      assetId: null,
      type: 'image',
      duration: null,
      exif: undefined,
      base64: null,
      pairedVideoAsset: null,
    });
    mockStore.mockImplementation(async (id: string) => ({ fileName: `${id}.jpg` }));
  });

  async function addPicture(current: () => NoteImageDrafts) {
    await act(async () => {
      await current().add('library');
    });
  }

  it('deletes newly picked files when the form discards them', async () => {
    const { current } = await setup();

    await addPicture(current);
    expect(current().images).toHaveLength(1);
    const stagedFile = current().images[0]!.fileName;
    expect(mockDelete).not.toHaveBeenCalled();

    await act(async () => current().discard());

    expect(mockDelete).toHaveBeenCalledWith([stagedFile]);
    expect(current().images).toEqual([]);
  });

  it('keeps committed pictures when the screen unmounts', async () => {
    const { current, unmount } = await setup();

    await addPicture(current);
    await act(async () => current().commit());
    await unmount();

    expect(mockDelete).not.toHaveBeenCalled();
  });

  it('deletes uncommitted pictures when the screen unmounts', async () => {
    const { current, unmount } = await setup();

    await addPicture(current);
    const stagedFile = current().images[0]!.fileName;
    await unmount();

    expect(mockDelete).toHaveBeenCalledWith([stagedFile]);
  });

  it('removes existing pictures from the draft without touching their files', async () => {
    const { current } = await setup([existing]);
    expect(current().images.map((image) => image.id)).toEqual([existing.id]);

    await act(async () => current().remove(existing.id));

    expect(current().images).toEqual([]);
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it('deletes the file of a newly picked picture as soon as it is removed', async () => {
    const { current } = await setup([existing]);

    await addPicture(current);
    const staged = current().images.find((image) => image.id !== existing.id)!;
    await act(async () => current().remove(staged.id));

    expect(mockDelete).toHaveBeenCalledWith([staged.fileName]);
    expect(current().images.map((image) => image.id)).toEqual([existing.id]);
  });

  it('reports a cancelled picker without changing the draft', async () => {
    mockPick.mockResolvedValue(null);
    const { current } = await setup();

    await addPicture(current);

    expect(current().images).toEqual([]);
    expect(mockDelete).not.toHaveBeenCalled();
  });
});
