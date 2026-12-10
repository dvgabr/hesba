import { HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  monospacedDigit,
  padding,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { HesbaWidgetProps } from './types';

/**
 * Home-screen widget for iOS. The layout runs in the widget extension's own
 * JavaScript runtime, so it only uses SwiftUI views and values passed in
 * through `updateSnapshot`. Every constant and helper lives inside the
 * function on purpose: module-scope values are not available there.
 */
const HesbaWidget = (props: HesbaWidgetProps, environment: WidgetEnvironment) => {
  'widget';
  const compact = environment.widgetFamily === 'systemSmall';
  const colors = environment.colorScheme === 'dark' ? props.colors.dark : props.colors.light;
  const anchor = props.rtl ? 'trailing' : 'leading';

  const label = (text: string, size: number, weight: 'medium' | 'semibold') => (
    <Text
      modifiers={[
        font({ size, weight }),
        foregroundStyle(colors.muted),
        lineLimit(1),
        minimumScaleFactor(0.8),
      ]}
    >
      {text}
    </Text>
  );

  const amount = (text: string, size: number, color: string) => (
    <Text
      modifiers={[
        font({ size, weight: 'semibold', design: 'rounded' }),
        monospacedDigit(),
        foregroundStyle(color),
        lineLimit(1),
        minimumScaleFactor(0.7),
      ]}
    >
      {text}
    </Text>
  );

  const section = (text: string, value: string, color: string) => (
    <HStack spacing={6}>
      {props.rtl ? amount(value, compact ? 12 : 13, color) : label(text, 11, 'medium')}
      <Spacer />
      {props.rtl ? label(text, 11, 'medium') : amount(value, compact ? 12 : 13, color)}
    </HStack>
  );

  const header = (
    <Text
      modifiers={[
        font({ size: 10, weight: 'semibold' }),
        foregroundStyle(colors.accent),
        lineLimit(1),
        minimumScaleFactor(0.8),
      ]}
    >
      {props.spendingLabel}
    </Text>
  );
  const month = label(props.monthLabel, 10, 'medium');

  return (
    <VStack
      alignment={anchor}
      spacing={compact ? 3 : 5}
      modifiers={[
        padding({ all: compact ? 12 : 14 }),
        frame({
          maxWidth: Infinity,
          maxHeight: Infinity,
          alignment: props.rtl ? 'topTrailing' : 'topLeading',
        }),
        containerBackground(colors.background, 'widget'),
      ]}
    >
      <HStack spacing={6}>
        {props.rtl ? month : header}
        <Spacer />
        {props.rtl ? header : month}
      </HStack>

      <Text
        modifiers={[
          font({ size: compact ? 24 : 28, weight: 'bold', design: 'rounded' }),
          monospacedDigit(),
          foregroundStyle(colors.text),
          lineLimit(1),
          minimumScaleFactor(0.6),
        ]}
      >
        {props.spendingValue}
      </Text>

      {props.savingsValue === '' ? null : section(
        props.savingsLabel,
        props.savingsValue,
        colors.savings,
      )}
      {props.zakatValue === '' ? null : section(props.zakatLabel, props.zakatValue, colors.zakat)}

      <Spacer />

      {compact ? null : label(props.updatedLabel, 9, 'medium')}
    </VStack>
  );
};

export default createWidget('HesbaWidget', HesbaWidget, {
  monthLabel: '',
  spendingLabel: '',
  spendingValue: '—',
  savingsLabel: '',
  savingsValue: '',
  zakatLabel: '',
  zakatValue: '',
  updatedLabel: '',
  rtl: false,
  colors: {
    light: {
      background: '#FFFFFF',
      text: '#10281F',
      muted: '#5C7268',
      accent: '#187A5B',
      savings: '#D98E04',
      zakat: '#673AB7',
    },
    dark: {
      background: '#222235',
      text: '#F5F5FA',
      muted: '#A4A4BB',
      accent: '#00BFA5',
      savings: '#D98E04',
      zakat: '#9575CD',
    },
  },
});
