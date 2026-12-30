import { useState } from 'react';

import { Ionicons } from '@expo/vector-icons';
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Image, Modal, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';

import { AppText } from '@/components/common/AppText';
import { IconButton } from '@/components/common/IconButton';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import { noteImageUri } from '@/services/local/noteImages';
import type { NoteImage } from '@/types';

const MAX_ZOOM = 3;
const DOUBLE_TAP_ZOOM = 2.5;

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
  /** Overrides tapping a picture; by default it opens the zoomable viewer. */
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
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  if (images.length === 0) return null;

  return (
    <>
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
            onPress={onPress ? () => onPress(index) : () => setViewerIndex(index)}
            onRemove={onRemove}
          />
        ))}
      </ScrollView>
      {onPress ? null : (
        <NoteImageViewer
          images={images}
          index={viewerIndex}
          onClose={() => setViewerIndex(null)}
        />
      )}
    </>
  );
}

interface NoteImageViewerProps {
  images: readonly NoteImage[];
  /** Index to show, or `null` when the viewer is closed. */
  index: number | null;
  onClose: () => void;
}

/** Full-screen, zoomable look at one picture. */
export function NoteImageViewer({ images, index, onClose }: NoteImageViewerProps) {
  const t = useStrings();
  const image = index === null ? undefined : images[index];
  if (!image) return null;

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <View className="flex-1 bg-black/95">
          <ViewerPicture key={image.id} image={image} />
          <View className="absolute right-4 top-12">
            <IconButton
              icon="close"
              label={t.close}
              size="md"
              onPress={onClose}
              testID="close-note-image"
            />
          </View>
          <View
            pointerEvents="none"
            className="absolute bottom-10 left-0 right-0 items-center px-6"
          >
            <AppText
              variant="caption"
              className="text-center text-[12px]"
              style={{ color: 'rgba(255,255,255,0.78)' }}
            >
              {t.zoomHint}
            </AppText>
          </View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

/** Keyed by picture id, so opening a different picture starts from a clean state. */
function ViewerPicture({ image }: { image: NoteImage }) {
  const t = useStrings();
  const { palette } = useAppTheme();
  const { width, height } = useWindowDimensions();
  const [missing, setMissing] = useState(false);

  const scale = useSharedValue(1);
  const baseScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const baseX = useSharedValue(0);
  const baseY = useSharedValue(0);

  const pinch = usePinchGesture({
    onBegin: () => {
      'worklet';
      baseScale.value = scale.value;
    },
    onUpdate: (event) => {
      'worklet';
      const next = Math.min(Math.max(baseScale.value * event.scale, 1), MAX_ZOOM);
      scale.value = next;
      if (next <= 1) {
        translateX.value = 0;
        translateY.value = 0;
      }
    },
    onFinalize: () => {
      'worklet';
      if (scale.value < 1.05) {
        scale.value = withTiming(1);
        translateX.value = withTiming(0);
        translateY.value = withTiming(0);
        return;
      }
      const maxX = (width * (scale.value - 1)) / 2;
      const maxY = (height * (scale.value - 1)) / 2;
      translateX.value = withTiming(Math.min(Math.max(translateX.value, -maxX), maxX));
      translateY.value = withTiming(Math.min(Math.max(translateY.value, -maxY), maxY));
    },
  });

  const pan = usePanGesture({
    minDistance: 6,
    onBegin: () => {
      'worklet';
      baseX.value = translateX.value;
      baseY.value = translateY.value;
    },
    onUpdate: (event) => {
      'worklet';
      if (scale.value <= 1) return;
      const maxX = (width * (scale.value - 1)) / 2;
      const maxY = (height * (scale.value - 1)) / 2;
      translateX.value = Math.min(Math.max(baseX.value + event.translationX, -maxX), maxX);
      translateY.value = Math.min(Math.max(baseY.value + event.translationY, -maxY), maxY);
    },
  });

  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    onActivate: () => {
      'worklet';
      if (scale.value > 1) {
        scale.value = withTiming(1);
        translateX.value = withTiming(0);
        translateY.value = withTiming(0);
      } else {
        scale.value = withTiming(DOUBLE_TAP_ZOOM);
      }
    },
  });

  const gesture = useSimultaneousGestures(pinch, pan, doubleTap);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  if (missing) {
    return (
      <View className="flex-1 items-center justify-center px-6">
        <Ionicons name="image-outline" size={36} color={palette.textMuted} />
        <AppText variant="caption" className="mt-2 text-center" style={{ color: '#FFFFFF' }}>
          {t.imageMissing}
        </AppText>
      </View>
    );
  }

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View className="flex-1 items-center justify-center" style={animatedStyle}>
        <Image
          source={{ uri: noteImageUri(image.fileName) }}
          style={{ width: '100%', height: '100%' }}
          resizeMode="contain"
          onError={() => setMissing(true)}
          testID="note-image-viewer-image"
        />
      </Animated.View>
    </GestureDetector>
  );
}
