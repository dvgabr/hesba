import { Stack } from 'expo-router';

/** Shopping screens stay inside the tab navigator so the tab bar is always visible. */
export default function ListStackLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />;
}
