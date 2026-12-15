import { useRef, type ReactNode } from 'react';

import { useSegments } from 'expo-router';
import { KeyboardAvoidingView, ScrollView, View, type ViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FormFocusProvider, useFormFocusOrder, type ScrollHandle } from './formFocus';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage } from '@/hooks/useStrings';

interface ScreenProps extends Omit<ViewProps, 'children'> {
  children: ReactNode;
  /**
   * Set false for screens that render their own virtualized list. A nested
   * ScrollView would disable the list's recycling and make long catalogs slow.
   */
  scroll?: boolean;
  contentClassName?: string;
  /**
   * Pinned below the scroll area, above the tab bar. Use it for the primary
   * action of a detail screen so it stays reachable while the content scrolls.
   */
  footer?: ReactNode;
}

export function Screen({
  children,
  testID,
  scroll = true,
  contentClassName = '',
  footer,
  ...props
}: ScreenProps) {
  const { palette } = useAppTheme();
  const language = useLanguage();
  const segments = useSegments();
  const direction = language === 'ar' ? 'rtl' : 'ltr';

  // Tab screens sit above the tab bar, which already pads itself with the
  // Android/iOS bottom inset. Every other screen reaches the bottom edge, so it
  // has to apply the inset itself or content ends up under the system bar.
  const insideTabs = segments[0] === '(tabs)';
  const scrollRef = useRef<ScrollHandle>(null);
  const focusOrder = useFormFocusOrder(scrollRef);

  const content = (
    <View
      className={
        scroll
          ? // Tab screens carry the floating quick-add button at the bottom
            // right, so their content keeps enough slack to scroll clear of it.
            `w-full max-w-[720px] self-center px-5 ${insideTabs ? 'pb-24' : 'pb-12'} pt-4 ${contentClassName}`
          : `w-full max-w-[720px] flex-1 self-center px-5 pb-6 pt-4 ${contentClassName}`
      }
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
      {/* Padding on both platforms. Android used to shrink the window itself
          (`adjustResize`), but edge-to-edge builds no longer do, which is why
          a form could type into a field the keyboard was covering. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <FormFocusProvider value={focusOrder}>
      {scroll ? (
        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="none"
          contentContainerStyle={{ flexGrow: 1 }}
          style={{ flex: 1 }}
          nestedScrollEnabled
        >
          {content}
        </ScrollView>
      ) : (
        content
      )}
      {footer ? (
        <View
          className="border-t px-5 pb-3 pt-3"
          style={{
            borderTopColor: palette.border,
            backgroundColor: palette.background,
            direction,
          }}
        >
          <View className="w-full max-w-[720px] self-center">{footer}</View>
        </View>
      ) : null}
      </FormFocusProvider>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
