import '../../global.css';

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { AppEffects } from '@/components/common/AppEffects';

function AppRoot() {
  return (
    <>
      <StatusBar style="auto" />
      <AppEffects />
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="welcome" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="list" />
        <Stack.Screen name="product" />
        <Stack.Screen name="categories" />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
      <AppRoot />
  );
}
