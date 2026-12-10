import { MASKED_AMOUNT, formatMoney } from '@/utils/money';
import type { WidgetColors } from '@/widgets/types';

import { buildHomeWidgetProps, type HomeWidgetSnapshotInput } from '../snapshot';

const light: WidgetColors = {
  background: '#FFFFFF',
  text: '#10281F',
  muted: '#5C7268',
  accent: '#187A5B',
  savings: '#D98E04',
  zakat: '#673AB7',
};
const dark: WidgetColors = { ...light, background: '#222235', text: '#F5F5FA' };

function input(overrides: Partial<HomeWidgetSnapshotInput> = {}): HomeWidgetSnapshotInput {
  return {
    monthLabel: 'December 2026',
    spendingMinor: 123450,
    savingsMinor: 500000,
    zakatMinor: 2500,
    currency: 'EGP',
    hideAmounts: false,
    showSavings: true,
    showZakat: true,
    updatedLabel: 'Updated 10:30',
    labels: { spending: 'Spent this month', savings: 'Total savings', zakat: 'Zakat left' },
    rtl: false,
    colors: { light, dark },
    ...overrides,
  };
}

describe('home widget snapshot', () => {
  it('formats every section in the selected currency', () => {
    const props = buildHomeWidgetProps(input());

    expect(props.monthLabel).toBe('December 2026');
    expect(props.spendingLabel).toBe('Spent this month');
    expect(props.spendingValue).toBe(formatMoney(123450, 'EGP'));
    expect(props.savingsLabel).toBe('Total savings');
    expect(props.savingsValue).toBe(formatMoney(500000, 'EGP'));
    expect(props.zakatLabel).toBe('Zakat left');
    expect(props.zakatValue).toBe(formatMoney(2500, 'EGP'));
    expect(props.updatedLabel).toBe('Updated 10:30');
    expect(props.colors).toEqual({ light, dark });
  });

  it('drops a section the user turned off without losing its label', () => {
    const props = buildHomeWidgetProps(input({ showSavings: false }));

    expect(props.savingsValue).toBe('');
    expect(props.savingsLabel).toBe('Total savings');
    expect(props.zakatValue).toBe(formatMoney(2500, 'EGP'));
  });

  it('can hide every amount while still showing the sections', () => {
    const props = buildHomeWidgetProps(input({ hideAmounts: true }));

    expect(props.spendingValue).toBe(MASKED_AMOUNT);
    expect(props.savingsValue).toBe(MASKED_AMOUNT);
    expect(props.zakatValue).toBe(MASKED_AMOUNT);
  });

  it('passes the layout direction through to the widget', () => {
    expect(buildHomeWidgetProps(input({ rtl: true })).rtl).toBe(true);
    expect(buildHomeWidgetProps(input()).rtl).toBe(false);
  });
});
