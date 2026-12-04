import { Stack } from 'expo-router';

import { useIsRtl } from '@/hooks/useStrings';

export const unstable_settings = {
  anchor: 'index',
};

/** Savings screens live inside the tabs group so the tab bar stays visible. */
export default function SavingsStackLayout() {
  const isRtl = useIsRtl();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: isRtl ? 'slide_from_left' : 'slide_from_right',
      }}
    />
  );
}
