import '../../global.css';

import { Drawer } from 'expo-router/drawer';
import { NavigationBar } from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import { useWindowDimensions, View } from 'react-native';

import { AppEffects } from '@/components/common/AppEffects';
import { AppDrawerContent } from '@/components/navigation/AppDrawerContent';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useIsRtl } from '@/hooks/useStrings';
import { AppConfigProvider } from '@/providers/AppConfigProvider';

function AppRoot() {
  const { isDark, palette } = useAppTheme();
  const isRtl = useIsRtl();
  const { width } = useWindowDimensions();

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
        <Drawer
          drawerContent={(props) => <AppDrawerContent {...props} />}
          screenOptions={{
            headerShown: false,
            drawerType: 'front',
            // The drawer must follow the reading direction, not just the text.
            drawerPosition: isRtl ? 'right' : 'left',
            drawerStyle: {
              width: Math.min(320, width * 0.86),
              backgroundColor: palette.surface,
            },
            overlayColor: 'rgba(15, 23, 42, 0.38)',
            swipeEdgeWidth: 48,
            swipeMinDistance: 24,
          }}
        >
          {/* These two only redirect, so they must not open the menu. */}
          <Drawer.Screen name="index" options={{ swipeEnabled: false }} />
          <Drawer.Screen name="welcome" options={{ swipeEnabled: false }} />
          <Drawer.Screen name="(tabs)" />
          {/* Root-level utility screens stay reachable regardless of which
              tab stack is mounted. */}
          <Drawer.Screen name="about" options={{ swipeEnabled: false }} />
          <Drawer.Screen name="privacy" options={{ swipeEnabled: false }} />
          <Drawer.Screen name="contact" options={{ swipeEnabled: false }} />
        </Drawer>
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
