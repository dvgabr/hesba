import type { ReactNode } from 'react';

import { useSegments } from 'expo-router';
import { ScrollView, View, type ViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage } from '@/hooks/useStrings';

interface ScreenProps extends Omit<ViewProps, 'children'> {
  children: ReactNode;
  /**
   * Set false for screens that render their own virtualized list. A nested
   * ScrollView would disable the list's recycling and make long catalogs slow.
   */
  scroll?: boolean;
}

export function Screen({ children, testID, scroll = true, ...props }: ScreenProps) {
  const { palette } = useAppTheme();
  const language = useLanguage();
  const segments = useSegments();
  const direction = language === 'ar' ? 'rtl' : 'ltr';

  // Tab screens sit above the tab bar, which already pads itself with the
  // Android/iOS bottom inset. Every other screen reaches the bottom edge, so it
  // has to apply the inset itself or content ends up under the system bar.
  const insideTabs = segments[0] === '(tabs)';

  const content = (
    <View
      className={scroll ? 'px-5 pb-10 pt-5' : 'flex-1 px-5 pb-10 pt-5'}
      style={{ direction }}
    >
      {children}
    </View>
  );

  return (
    <SafeAreaView
      testID={testID}
      edges={insideTabs ? ['top', 'left', 'right'] : ['top', 'bottom', 'left', 'right']}
      className="flex-1"
      style={{ backgroundColor: palette.background }}
      {...props}
    >
      {scroll ? (
        <ScrollView keyboardShouldPersistTaps="handled">{content}</ScrollView>
      ) : content}
    </SafeAreaView>
  );
}
