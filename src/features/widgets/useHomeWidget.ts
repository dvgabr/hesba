import { useEffect, useMemo } from 'react';

import { useZakatStrings } from '@/features/zakat/useZakatStrings';
import { useIsRtl, useLanguage, useStrings } from '@/hooks/useStrings';
import { publishHomeWidget } from '@/services/widgets/homeWidget';
import { usePreferencesStore } from '@/store/preferences';
import { COLORS, colors } from '@/theme';
import { formatMonthYear, formatTime } from '@/utils/dates';
import type { WidgetColors } from '@/widgets/types';

import { buildHomeWidgetProps } from './snapshot';

/**
 * Home-screen widgets follow the system appearance, not the in-app theme
 * switch, so both palettes travel with every snapshot.
 */
const WIDGET_COLORS: { light: WidgetColors; dark: WidgetColors } = {
  light: {
    background: colors.light.surface,
    text: colors.light.text,
    muted: colors.light.textMuted,
    accent: colors.light.primary,
    savings: COLORS.golden,
    zakat: COLORS.violet,
  },
  dark: {
    background: colors.dark.surface,
    text: colors.dark.text,
    muted: colors.dark.textMuted,
    accent: colors.dark.primary,
    savings: COLORS.golden,
    zakat: COLORS.violet,
  },
};

export interface HomeWidgetData {
  /** Reference date; it drives the month label and only changes at a month boundary. */
  now: Date;
  spendingMinor: number;
  savingsMinor: number;
  zakatMinor: number;
}

/**
 * Publishes the dashboard figures to the device home-screen widget whenever
 * one of them changes. The widget keeps its last snapshot when the app is
 * closed, so this is a best-effort refresh, never a source of truth.
 */
export function useHomeWidget({ now, spendingMinor, savingsMinor, zakatMinor }: HomeWidgetData) {
  const t = useStrings();
  const zt = useZakatStrings();
  const language = useLanguage();
  const rtl = useIsRtl();
  const currency = usePreferencesStore((state) => state.currency);
  const hideAmounts = usePreferencesStore((state) => state.hideAmounts);
  const showSavings = usePreferencesStore((state) => state.widgetShowSavings);
  const showZakat = usePreferencesStore((state) => state.widgetShowZakat);

  const year = now.getFullYear();
  const month = now.getMonth() + 1;

  const props = useMemo(
    () =>
      buildHomeWidgetProps({
        monthLabel: formatMonthYear(year, month, language),
        spendingMinor,
        savingsMinor,
        zakatMinor,
        currency,
        hideAmounts,
        showSavings,
        showZakat,
        // Stamped when the snapshot is published, not while rendering.
        updatedLabel: '',
        labels: {
          spending: t.spentThisMonth,
          savings: t.totalSavings,
          zakat: zt.remaining,
        },
        rtl,
        colors: WIDGET_COLORS,
      }),
    [
      year,
      month,
      language,
      spendingMinor,
      savingsMinor,
      zakatMinor,
      currency,
      hideAmounts,
      showSavings,
      showZakat,
      t.spentThisMonth,
      t.totalSavings,
      zt.remaining,
      rtl,
    ],
  );

  useEffect(() => {
    publishHomeWidget({
      ...props,
      updatedLabel: `${t.widgetUpdated} ${formatTime(Date.now(), language)}`,
    });
  }, [props, t.widgetUpdated, language]);
}
