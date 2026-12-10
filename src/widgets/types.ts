/**
 * Props exchanged with the device home-screen widget.
 *
 * The widget runs in an isolated JavaScript runtime, so everything it needs —
 * labels, formatted amounts and colors — travels in this plain JSON payload.
 * Amounts are already formatted by the app because the widget runtime has no
 * access to the locale helpers, the currency preference or the theme.
 */
export interface WidgetColors {
  background: string;
  text: string;
  muted: string;
  accent: string;
  savings: string;
  zakat: string;
}

/** The slice of the widget factory the app itself needs. */
export interface HesbaWidgetHandle {
  updateSnapshot: (props: HesbaWidgetProps) => void;
  reload: () => void;
}

export interface HesbaWidgetProps {
  /** Localized calendar month, for example "December 2026". */
  monthLabel: string;
  spendingLabel: string;
  spendingValue: string;
  savingsLabel: string;
  /** Empty when the user turned the savings section off in Settings. */
  savingsValue: string;
  zakatLabel: string;
  /** Empty when the user turned the Zakat section off in Settings. */
  zakatValue: string;
  updatedLabel: string;
  /** Arabic layouts read right to left, matching the in-app language choice. */
  rtl: boolean;
  /** Both palettes travel so the widget follows the system appearance. */
  colors: { light: WidgetColors; dark: WidgetColors };
}
