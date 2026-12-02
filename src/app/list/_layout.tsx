import { Stack } from 'expo-router';

import { useIsRtl } from '@/hooks/useStrings';

/** Shopping list screens are a root stack so they stay reachable outside the tabs. */
export default function ListStackLayout() {
  const isRtl = useIsRtl();
  return <Stack screenOptions={{ headerShown: false, animation: isRtl ? 'slide_from_left' : 'slide_from_right' }} />;
}
