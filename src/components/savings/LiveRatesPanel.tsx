import type { ComponentProps } from 'react';
import { useState } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/common/AppText';
import { Card } from '@/components/common/Card';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useRates } from '@/hooks/useRates';
import { useStrings } from '@/hooks/useStrings';
import { usePreferencesStore } from '@/store/preferences';
import { CURRENCIES, type CurrencyCode } from '@/types';
import { formatTime } from '@/utils/dates';
import { formatMoney } from '@/utils/money';
import { convertMinor, goldGramPriceMinor } from '@/utils/rates';

type IconName = ComponentProps<typeof Ionicons>['name'];

function RateRow({
  label,
  value,
  icon,
  first,
}: {
  label: string;
  value: string;
  icon: IconName;
  first: boolean;
}) {
  const { palette } = useAppTheme();
  return (
    <View
      className={`flex-row items-center justify-between gap-3 py-2 ${first ? '' : 'border-t'}`}
      style={first ? undefined : { borderColor: palette.border }}
    >
      <View className="min-w-0 flex-1 flex-row items-center gap-2">
        <Ionicons name={icon} size={14} color={palette.textMuted} />
        <AppText variant="caption" className="text-[12px]">
          {label}
        </AppText>
      </View>
      <AppText variant="body" className="text-[13px] font-semibold" numberOfLines={1}>
        {value}
      </AppText>
    </View>
  );
}

/**
 * Read-only market snapshot. The app never lets users override these values,
 * so savings are always valued from the latest fetched FX and gold prices.
 *
 * Collapsed by default: rates are reference data, not part of the savings
 * workflow, so they stay out of the way until the user asks for them.
 */
export function LiveRatesPanel() {
  const t = useStrings();
  const { palette } = useAppTheme();
  const currency = usePreferencesStore((state) => state.currency);
  const { rates, loading } = useRates();
  const [expanded, setExpanded] = useState(false);

  const currencyRows = CURRENCIES.filter((code) => code !== currency).map((code) => ({
    code: code as CurrencyCode,
    value: rates ? formatMoney(convertMinor(100, code, currency, rates), currency) : '—',
  }));

  const goldRows = [24, 21].map((karat) => ({
    karat,
    value: rates ? formatMoney(goldGramPriceMinor(rates, currency, karat), currency) : '—',
  }));

  return (
    <Card className="mb-5" tint={palette.primary}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={expanded ? t.showLess : t.showMore}
        testID="live-rates-toggle"
        onPress={() => setExpanded((value) => !value)}
        className="-m-1 flex-row items-start gap-3 rounded-xl p-1 active:opacity-70"
      >
        <View className="min-w-0 flex-1">
          <AppText variant="heading">{t.liveRates}</AppText>
          {expanded ? (
            <AppText variant="caption" muted className="mt-0.5 text-[11px]">
              {t.liveRatesHint}
            </AppText>
          ) : null}
        </View>
        <View
          className="rounded-full px-2 py-0.5"
          style={{ backgroundColor: `${palette.primary}14` }}
        >
          <AppText variant="label" className="text-[10px]" style={{ color: palette.primary }}>
            {t.live}
          </AppText>
        </View>
        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={palette.textMuted}
        />
      </Pressable>

      {expanded ? (
        <View className="mt-3">
          {rates ? (
            <>
              <AppText variant="label" muted className="mb-1 text-[10px]">
                {t.currencyRates}
              </AppText>
              {currencyRows.map((row, index) => (
                <RateRow
                  key={row.code}
                  label={`1 ${row.code}`}
                  value={row.value}
                  icon="swap-horizontal-outline"
                  first={index === 0}
                />
              ))}

              <AppText variant="label" muted className="mb-1 mt-3 text-[10px]">
                {t.goldRates}
              </AppText>
              {goldRows.map((row, index) => (
                <RateRow
                  key={row.karat}
                  label={t.goldKaratPrice.replace('{karat}', String(row.karat))}
                  value={row.value}
                  icon="sparkles-outline"
                  first={index === 0}
                />
              ))}

              <AppText variant="caption" muted className="mt-3 text-[10px]">
                {`${t.ratesUpdated} ${formatTime(rates.fetchedAt)}`}
              </AppText>
            </>
          ) : (
            <AppText variant="caption" muted>
              {loading ? t.loadingRates : t.ratesUnavailable}
            </AppText>
          )}
        </View>
      ) : null}
    </Card>
  );
}
