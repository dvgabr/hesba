import { useState } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { Image, Modal, Pressable, ScrollView, View } from 'react-native';

import { AppText } from '@/components/common/AppText';
import { IconButton } from '@/components/common/IconButton';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import { noteImageUri } from '@/services/local/noteImages';
import type { NoteImage } from '@/types';

interface NoteImageTileProps {
  image: NoteImage;
  size: number;
  onPress?: () => void;
  onRemove?: (imageId: string) => void;
}

/**
 * One picture of a note. The file is read through `noteImageUri` on every
 * render, and a picture that cannot be loaded — the file was deleted, the
 * device was restored from a backup without the pictures, or the format is not
 * readable — keeps its place with a plain "missing" label instead of leaving a
 * blank square or taking the note down with it.
 */
function NoteImageTile({ image, size, onPress, onRemove }: NoteImageTileProps) {
  const t = useStrings();
  const { palette } = useAppTheme();
  const [missing, setMissing] = useState(false);

  return (
    <View style={{ width: size, height: size }}>
      <Pressable
        accessibilityRole={onPress ? 'imagebutton' : 'image'}
        accessibilityLabel={onPress ? t.viewImage : t.noteImages}
        disabled={!onPress}
        onPress={onPress}
        className="overflow-hidden rounded-xl border active:opacity-80"
        style={{ borderColor: palette.border, backgroundColor: palette.surfaceMuted }}
      >
        {missing ? (
          <View className="flex-1 items-center justify-center px-1">
            <Ionicons name="image-outline" size={20} color={palette.textMuted} />
            <AppText variant="caption" muted className="mt-1 text-center text-[10px]">
              {t.imageMissing}
            </AppText>
          </View>
        ) : (
          <Image
            source={{ uri: noteImageUri(image.fileName) }}
            style={{ width: size, height: size }}
            resizeMode="cover"
            onError={() => setMissing(true)}
          />
        )}
      </Pressable>
      {onRemove ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.removeImage}
          hitSlop={8}
          onPress={() => onRemove(image.id)}
          testID={`remove-note-image-${image.id}`}
          className="absolute right-0.5 top-0.5 h-7 w-7 items-center justify-center rounded-full border active:opacity-70"
          style={{ backgroundColor: palette.surface, borderColor: palette.danger }}
        >
          <Ionicons name="close" size={16} color={palette.danger} />
        </Pressable>
      ) : null}
    </View>
  );
}

interface NoteImageGalleryProps {
  images: readonly NoteImage[];
  size?: number;
  /** Tapping a picture opens it full screen; omit for a read-only row. */
  onPress?: (index: number) => void;
  /** Shows a remove button on each picture; omit where pictures are read-only. */
  onRemove?: (imageId: string) => void;
  testID?: string;
}

/** The note's pictures as one scrollable row, in the order they were added. */
export function NoteImageGallery({
  images,
  size = 92,
  onPress,
  onRemove,
  testID,
}: NoteImageGalleryProps) {
  if (images.length === 0) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
      testID={testID}
    >
      {images.map((image, index) => (
        <NoteImageTile
          key={image.id}
          image={image}
          size={size}
          onPress={onPress ? () => onPress(index) : undefined}
          onRemove={onRemove}
        />
      ))}
    </ScrollView>
  );
}

interface NoteImageViewerProps {
  images: readonly NoteImage[];
  /** Index to show, or `null` when the viewer is closed. */
  index: number | null;
  onClose: () => void;
}

/** Full-screen look at one picture; tap anywhere or the close button to leave. */
export function NoteImageViewer({ images, index, onClose }: NoteImageViewerProps) {
  const t = useStrings();
  const image = index === null ? undefined : images[index];

  return (
    <Modal
      visible={Boolean(image)}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.close}
        onPress={onClose}
        className="flex-1 items-center justify-center bg-black/90"
      >
        {image ? <ViewerPicture key={image.id} image={image} /> : null}
        <View className="absolute right-4 top-12">
          <IconButton icon="close" label={t.close} size="md" onPress={onClose} testID="close-note-image" />
        </View>
      </Pressable>
    </Modal>
  );
}

/** Keyed by picture id, so opening a different picture starts from a clean state. */
function ViewerPicture({ image }: { image: NoteImage }) {
  const t = useStrings();
  const { palette } = useAppTheme();
  const [missing, setMissing] = useState(false);

  if (missing) {
    return (
      <View className="items-center px-6">
        <Ionicons name="image-outline" size={36} color={palette.textMuted} />
        <AppText variant="caption" className="mt-2 text-center" style={{ color: '#FFFFFF' }}>
          {t.imageMissing}
        </AppText>
      </View>
    );
  }

  return (
    <Image
      source={{ uri: noteImageUri(image.fileName) }}
      style={{
        width: '100%',
        aspectRatio: image.width > 0 && image.height > 0 ? image.width / image.height : 1,
      }}
      resizeMode="contain"
      onError={() => setMissing(true)}
      testID="note-image-viewer-image"
    />
  );
}
