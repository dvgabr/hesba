import type { CurrencyCode } from '@/types';
import { MASKED_AMOUNT, formatMoney } from '@/utils/money';
import type { HesbaWidgetProps, WidgetColors } from '@/widgets/types';

export interface HomeWidgetLabels {
  spending: string;
  savings: string;
  zakat: string;
}

export interface HomeWidgetSnapshotInput {
  /** Localized calendar month shown in the widget header. */
  monthLabel: string;
  spendingMinor: number;
  savingsMinor: number;
  zakatMinor: number;
  currency: CurrencyCode;
  /** Privacy mode from Settings: every amount becomes dots. */
  hideAmounts: boolean;
  /** Settings switch for the savings section of the widget. */
  showSavings: boolean;
  /** Settings switch for the Zakat section of the widget. */
  showZakat: boolean;
  updatedLabel: string;
  labels: HomeWidgetLabels;
  rtl: boolean;
  colors: { light: WidgetColors; dark: WidgetColors };
}

/**
 * Turns the dashboard numbers into the JSON payload the widget runtime
 * renders. A disabled section is sent as an empty string so the layout can
 * drop it without needing any app state.
 */
export function buildHomeWidgetProps(input: HomeWidgetSnapshotInput): HesbaWidgetProps {
  const format = (minor: number) =>
    input.hideAmounts ? MASKED_AMOUNT : formatMoney(minor, input.currency);

  return {
    monthLabel: input.monthLabel,
    spendingLabel: input.labels.spending,
    spendingValue: format(input.spendingMinor),
    savingsLabel: input.labels.savings,
    savingsValue: input.showSavings ? format(input.savingsMinor) : '',
    zakatLabel: input.labels.zakat,
    zakatValue: input.showZakat ? format(input.zakatMinor) : '',
    updatedLabel: input.updatedLabel,
    rtl: input.rtl,
    colors: input.colors,
  };
}
