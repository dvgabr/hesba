import { useEffect, useState } from 'react';

import { Animated, View, type DimensionValue } from 'react-native';

import { useAppTheme } from '@/hooks/useAppTheme';

interface SkeletonProps {
  width?: DimensionValue;
  height?: number;
  radius?: number;
  className?: string;
}

/** Soft pulsing block that keeps the layout stable while data arrives. */
export function Skeleton({ width = '100%', height = 14, radius = 8, className = '' }: SkeletonProps) {
  const { palette } = useAppTheme();
  const [opacity] = useState(() => new Animated.Value(0.45));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.9, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.45, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <Animated.View
      accessible={false}
      className={className}
      style={{
        width,
        height,
        borderRadius: radius,
        backgroundColor: palette.surfaceMuted,
        opacity,
      }}
    />
  );
}

/** Placeholder rows that mirror the real card rhythm. */
export function SkeletonList({ count = 3 }: { count?: number }) {
  const { palette } = useAppTheme();
  return (
    <View className="gap-3" accessibilityLabel="Loading">
      {Array.from({ length: count }, (_, index) => (
        <View
          key={index}
          className="rounded-2xl border p-4"
          style={{ backgroundColor: palette.surface, borderColor: palette.border }}
        >
          <View className="flex-row items-center gap-3">
            <Skeleton width={40} height={40} radius={12} />
            <View className="flex-1 gap-2">
              <Skeleton width="70%" height={14} />
              <Skeleton width="45%" height={11} />
            </View>
            <Skeleton width={54} height={24} radius={999} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Compact skeleton used by dashboards and detail headers. */
export function SkeletonBlock({ lines = 3, height = 14 }: { lines?: number; height?: number }) {
  return (
    <View className="gap-2">
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton key={index} width={index === 0 ? '55%' : index === lines - 1 ? '75%' : '100%'} height={height} />
      ))}
    </View>
  );
}
