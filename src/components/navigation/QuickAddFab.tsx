import { useEffect, useState } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { router, usePathname } from 'expo-router';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Keyboard,
  Platform,
  Pressable,
} from 'react-native';

import { useAppTheme } from '@/hooks/useAppTheme';
import { useIsRtl, useStrings } from '@/hooks/useStrings';

interface QuickAddFabProps {
  /** Distance from the bottom edge, normally the tab bar height plus a gap. */
  bottom: number;
}

// Web animations cannot run on the native driver; using it there only logs a
// warning and falls back to JS anyway.
const useNativeDriver = Platform.OS !== 'web';

/**
 * Floating quick-add action anchored to the bottom-start corner (left in
 * English, right in Arabic). It idles with a small bounce so the action is
 * easy to find, shrinks while pressed and follows the keyboard.
 */
export function QuickAddFab({ bottom }: QuickAddFabProps) {
  const t = useStrings();
  const isRtl = useIsRtl();
  const { palette } = useAppTheme();
  const pathname = usePathname();
  // `Animated.Value` instances are mutable and stable, so plain state (or a
  // one-time initializer) is enough and keeps the render pure.
  const [lift] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(1));
  const [reduceMotion, setReduceMotion] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active) setReduceMotion(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduceMotion,
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      lift.setValue(0);
      return;
    }

    const animation = Animated.loop(
      Animated.sequence([
        Animated.delay(900),
        Animated.timing(lift, {
          toValue: -9,
          duration: 240,
          easing: Easing.out(Easing.quad),
          useNativeDriver,
        }),
        Animated.timing(lift, {
          toValue: 0,
          duration: 220,
          easing: Easing.in(Easing.quad),
          useNativeDriver,
        }),
        Animated.timing(lift, {
          toValue: -4,
          duration: 130,
          easing: Easing.out(Easing.quad),
          useNativeDriver,
        }),
        Animated.timing(lift, {
          toValue: 0,
          duration: 140,
          easing: Easing.in(Easing.quad),
          useNativeDriver,
        }),
        Animated.delay(1500),
      ]),
    );

    animation.start();
    return () => {
      animation.stop();
      lift.setValue(0);
    };
  }, [lift, reduceMotion]);

  if (keyboardOpen) return null;

  const open = () => {
    // Passing the current route lets the quick-add screen return exactly where
    // the user was, even when it was opened from a nested screen.
    router.push({ pathname: '/(tabs)/quick-add', params: { from: pathname } });
  };

  const springTo = (value: number) => {
    Animated.spring(scale, {
      toValue: value,
      useNativeDriver,
      speed: 30,
      bounciness: value === 1 ? 6 : 0,
    }).start();
  };

  const horizontal = isRtl ? { right: 16 } : { left: 16 };

  return (
    <Animated.View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        bottom,
        ...horizontal,
        transform: [{ translateY: lift }, { scale }],
        zIndex: 40,
      }}
    >
      <Pressable
        testID="quick-add-fab"
        accessibilityRole="button"
        accessibilityLabel={t.quickAdd}
        onPress={open}
        onPressIn={() => springTo(0.9)}
        onPressOut={() => springTo(1)}
        className="active:opacity-90"
        style={{
          width: 56,
          height: 56,
          borderRadius: 28,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: palette.primary,
          borderWidth: 2,
          borderColor: `${palette.onPrimary}33`,
          shadowColor: '#000000',
          shadowOpacity: 0.22,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 4 },
          elevation: 8,
        }}
      >
        <Ionicons name="add" size={28} color={palette.onPrimary} />
      </Pressable>
    </Animated.View>
  );
}
