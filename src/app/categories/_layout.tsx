import { Stack } from 'expo-router';

/** Category management is a root stack so it stays reachable outside the tabs. */
export default function CategoriesStackLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />;
}
