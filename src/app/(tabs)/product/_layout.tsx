import { Stack } from 'expo-router';

/** Product screens stay inside the tab navigator so the tab bar is always visible. */
export default function ProductStackLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />;
}
