import { Stack } from 'expo-router';

/** Shopping list screens are a root stack so they stay reachable outside the tabs. */
export default function ListStackLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />;
}
