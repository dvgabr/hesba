import { useCallback } from 'react';

import { useNavigation } from 'expo-router';

import { IconButton } from './IconButton';
import { useStrings } from '@/hooks/useStrings';

type DrawerDispatch = {
  dispatch: (action: { type: string }) => void;
};

/**
 * Opens the root drawer from a screen nested inside the bottom tabs.
 * The `OPEN_DRAWER` action bubbles from the tab navigator to the drawer that
 * owns it, so this works from every tab stack without a direct parent lookup.
 */
export function DrawerMenuButton({
  size = 'md',
  testID = 'drawer-menu-button',
}: {
  size?: 'sm' | 'md';
  testID?: string;
}) {
  const t = useStrings();
  const navigation = useNavigation<DrawerDispatch>();

  const openDrawer = useCallback(() => {
    navigation.dispatch({ type: 'OPEN_DRAWER' });
  }, [navigation]);

  return (
    <IconButton
      icon="menu-outline"
      label={t.menu}
      size={size}
      onPress={openDrawer}
      testID={testID}
    />
  );
}
