import type { ReactNode } from 'react';

import { ScrollView, View, type ViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppTheme } from '@/hooks/useAppTheme';

interface ScreenProps extends Omit<ViewProps, 'children'> {
  children: ReactNode;
}

export function Screen({ children, testID, ...props }: ScreenProps) {
  const { palette } = useAppTheme();

  return (
    <SafeAreaView
      testID={testID}
      edges={['top', 'left', 'right']}
      className="flex-1"
      style={{ backgroundColor: palette.background }}
      {...props}
    >
      <ScrollView keyboardShouldPersistTaps="handled">
        <View className="px-5 pb-10 pt-5">{children}</View>
      </ScrollView>
    </SafeAreaView>
  );
}
