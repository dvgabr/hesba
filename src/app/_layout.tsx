import '../../global.css';

import { Stack } from 'expo-router';
import { NavigationBar } from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';

import { AppEffects } from '@/components/common/AppEffects';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useIsRtl } from '@/hooks/useStrings';
import { AppConfigProvider } from '@/providers/AppConfigProvider';

function AppRoot() {
  const { isDark } = useAppTheme();
  const isRtl = useIsRtl();

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {/* Android-only: `light` means light buttons, so a dark app needs it.
          With `enforceContrast: false` in app.json the OS stops painting its
          own scrim behind the buttons and the app shows through instead. */}
      <NavigationBar style={isDark ? 'light' : 'dark'} />
      <AppEffects />
      {/* Yoga inherits `direction`, so setting it once here covers every
          screen, the tab bar and any overlay without repeating it per screen. */}
      <View style={{ flex: 1, direction: isRtl ? 'rtl' : 'ltr' }}>
        <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="welcome" />
          <Stack.Screen name="(tabs)" />
        </Stack>
      </View>
    </>
  );
}

export default function RootLayout() {
  return (
    <AppConfigProvider>
      <AppRoot />
    </AppConfigProvider>
  );
}
