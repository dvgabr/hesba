import { Stack } from 'expo-router';

import { useIsRtl } from '@/hooks/useStrings';

/** Category management is a root stack so it stays reachable outside the tabs. */
export default function CategoriesStackLayout() {
  const isRtl = useIsRtl();
  return <Stack screenOptions={{ headerShown: false, animation: isRtl ? 'slide_from_left' : 'slide_from_right' }} />;
}
