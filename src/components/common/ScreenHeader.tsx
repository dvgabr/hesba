import type { ReactNode } from 'react';

import { View } from 'react-native';

import { AppText } from './AppText';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  /** Small uppercase context line shown above the title. */
  eyebrow?: string;
  action?: ReactNode;
  testID?: string;
}

/** Shared page heading so every screen starts with the same rhythm. */
export function ScreenHeader({ title, subtitle, eyebrow, action, testID }: ScreenHeaderProps) {
  return (
    <View className="mb-5 flex-row items-start justify-between gap-3" testID={testID}>
      <View className="min-w-0 flex-1">
        {eyebrow ? (
          <AppText variant="label" accent className="mb-1">
            {eyebrow}
          </AppText>
        ) : null}
        <AppText variant="title" numberOfLines={2}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" muted className="mt-1" numberOfLines={2}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {action ? <View className="shrink-0 items-end pt-0.5">{action}</View> : null}
    </View>
  );
}
