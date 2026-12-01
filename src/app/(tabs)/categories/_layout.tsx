import { Stack } from 'expo-router';

/** Category management stays inside the tab navigator so the tab bar is always visible. */
export default function CategoriesStackLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />;
}
