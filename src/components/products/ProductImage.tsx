import { useState } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { Image, View } from 'react-native';

import { useAppTheme } from '@/hooks/useAppTheme';
import { noteImageUri } from '@/services/local/noteImages';

interface ProductImageProps {
  /** File name inside the app's pictures folder; absent means the product has none. */
  fileName?: string;
  size: number;
  rounded?: 'lg' | 'xl';
  testID?: string;
}

/**
 * The product's one picture. A product without a picture, or one whose file went
 * missing, shows a quiet icon instead of an empty hole, so a card never collapses
 * and a broken reference never looks like a design bug.
 */
export function ProductImage({ fileName, size, rounded = 'lg', testID }: ProductImageProps) {
  const { palette } = useAppTheme();
  const [missing, setMissing] = useState(false);
  const radius = rounded === 'xl' ? 16 : 12;
  const show = Boolean(fileName) && !missing;

  return (
    <View
      testID={testID}
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: palette.surfaceMuted,
      }}
    >
      {show ? (
        <Image
          source={{ uri: noteImageUri(fileName as string) }}
          style={{ width: size, height: size }}
          resizeMode="cover"
          onError={() => setMissing(true)}
        />
      ) : (
        <Ionicons
          name="image-outline"
          size={Math.max(16, Math.round(size * 0.4))}
          color={palette.textMuted}
        />
      )}
    </View>
  );
}
