import { Column, Row, Text } from '@expo/ui/jetpack-compose';
import {
  background,
  fillMaxSize,
  fillMaxWidth,
  paddingAll,
} from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { HesbaWidgetProps } from './types';

/**
 * Home-screen widget for Android. Android widgets support a subset of the
 * Compose components and modifiers, so the layout only uses Column, Row, Text
 * and spacing/size modifiers, and every value arrives through props.
 */
const HesbaWidget = (props: HesbaWidgetProps, environment: WidgetEnvironment) => {
  'widget';
  const colors = environment.colorScheme === 'dark' ? props.colors.dark : props.colors.light;

  const label = (text: string, fontSize: number) => (
    <Text color={colors.muted} style={{ fontSize, fontWeight: '500' }} maxLines={1}>
      {text}
    </Text>
  );

  const amount = (text: string, fontSize: number, color: string) => (
    <Text color={color} style={{ fontSize, fontWeight: '700' }} maxLines={1}>
      {text}
    </Text>
  );

  const section = (text: string, value: string, color: string) => (
    <Row
      horizontalArrangement="spaceBetween"
      verticalAlignment="center"
      modifiers={[fillMaxWidth()]}
    >
      {props.rtl ? amount(value, 13, color) : label(text, 11)}
      {props.rtl ? label(text, 11) : amount(value, 13, color)}
    </Row>
  );

  const heading = (
    <Text color={colors.accent} style={{ fontSize: 10, fontWeight: '600' }} maxLines={1}>
      {props.spendingLabel}
    </Text>
  );
  const month = label(props.monthLabel, 10);

  return (
    <Column
      horizontalAlignment={props.rtl ? 'end' : 'start'}
      verticalArrangement="spaceBetween"
      modifiers={[fillMaxSize(), background(colors.background), paddingAll(14)]}
    >
      <Column
        horizontalAlignment={props.rtl ? 'end' : 'start'}
        verticalArrangement={{ spacedBy: 5 }}
      >
        <Row
          horizontalArrangement="spaceBetween"
          verticalAlignment="center"
          modifiers={[fillMaxWidth()]}
        >
          {props.rtl ? month : heading}
          {props.rtl ? heading : month}
        </Row>

        {amount(props.spendingValue, 26, colors.text)}

        {props.savingsValue === ''
          ? null
          : section(props.savingsLabel, props.savingsValue, colors.savings)}
        {props.zakatValue === ''
          ? null
          : section(props.zakatLabel, props.zakatValue, colors.zakat)}
      </Column>

      {label(props.updatedLabel, 9)}
    </Column>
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
