import { View } from 'react-native';

import { StatePanel } from '@/components/common';
import type { ZakatWarning } from '@/types';
import { useZakatStrings } from '../useZakatStrings';

interface ZakatWarningPanelProps {
  warnings: readonly ZakatWarning[];
  onFixPrices?: () => void;
  onSetSchedule?: () => void;
  onAddAsset?: () => void;
}

/**
 * Renders each warning code once, in plain language. Warnings never block the
 * dashboard: they explain why a number is zero or provisional.
 */
export function ZakatWarningPanel({
  warnings,
  onFixPrices,
  onSetSchedule,
  onAddAsset,
}: ZakatWarningPanelProps) {
  const t = useZakatStrings();
  const seen = new Set<string>();
  const unique = warnings.filter((warning) => {
    if (seen.has(warning.code)) return false;
    seen.add(warning.code);
    return true;
  });

  return (
    <View className="mb-4 gap-2">
      {unique.map((warning) => {
        switch (warning.code) {
          case 'missing_nisab_price':
            return (
              <StatePanel
                key={warning.code}
                kind="error"
                icon="pricetag-outline"
                title={t.warningMissingNisabPrice}
                message={t.warningMissingNisabPriceHint}
                actionLabel={onFixPrices ? t.fixPrices : undefined}
                onAction={onFixPrices}
              />
            );
          case 'below_nisab':
            return (
              <StatePanel
                key={warning.code}
                kind="neutral"
                icon="arrow-down-circle-outline"
                title={t.warningBelowNisab}
                message={t.warningBelowNisabHint}
              />
            );
          case 'no_eligible_assets':
            return (
              <StatePanel
                key={warning.code}
                kind="neutral"
                icon="add-circle-outline"
                title={t.warningNoEligibleAssets}
                message={t.warningNoEligibleAssetsHint}
                actionLabel={onAddAsset ? t.addAsset : undefined}
                onAction={onAddAsset}
              />
            );
          case 'using_recorded_asset_value':
            return (
              <StatePanel
                key={warning.code}
                kind="neutral"
                icon="information-circle-outline"
                title={t.warningRecordedValue}
                message={t.warningRecordedValueHint}
              />
            );
          case 'wealth_dropped_below_nisab':
            return (
              <StatePanel
                key={warning.code}
                kind="error"
                icon="alert-circle-outline"
                title={t.warningWealthDropped}
                message={t.warningWealthDroppedHint}
                actionLabel={onSetSchedule ? t.settings : undefined}
                onAction={onSetSchedule}
              />
            );
          case 'hawl_not_started':
            return (
              <StatePanel
                key={warning.code}
                kind="neutral"
                icon="time-outline"
                title={t.warningHawlNotStarted}
                message={t.warningHawlNotStartedHint}
                actionLabel={onSetSchedule ? t.setSchedule : undefined}
                onAction={onSetSchedule}
              />
            );
          default:
            return null;
        }
      })}
    </View>
  );
}
