import { Stack } from 'expo-router';

/** Product screens are a root stack so they stay reachable outside the tabs. */
export default function ProductStackLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />;
}
