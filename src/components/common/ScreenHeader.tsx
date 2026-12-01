import type { ReactNode } from 'react';

import { View } from 'react-native';

import { AppText } from './AppText';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  testID?: string;
}

/** Shared page heading so every screen starts with the same rhythm. */
export function ScreenHeader({ title, subtitle, action, testID }: ScreenHeaderProps) {
  return (
    <View className="mb-6 flex-row items-start justify-between gap-3" testID={testID}>
      <View className="min-w-0 flex-1">
        <AppText variant="title">{title}</AppText>
        {subtitle ? (
          <AppText variant="caption" muted className="mt-1">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {action ? <View className="shrink-0 items-end">{action}</View> : null}
    </View>
  );
}
