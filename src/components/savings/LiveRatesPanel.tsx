import type { ComponentProps, ReactNode } from 'react';
import { useState } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/common/AppText';
import { Card } from '@/components/common/Card';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useRates } from '@/hooks/useRates';
import { useStrings } from '@/hooks/useStrings';
import { usePreferencesStore } from '@/store/preferences';
import { COLORS } from '@/theme';
import { CURRENCIES, type CurrencyCode } from '@/types';
import { formatTime } from '@/utils/dates';
import { formatMoney } from '@/utils/money';
import { convertMinor, goldGramPriceMinor } from '@/utils/rates';

type IconName = ComponentProps<typeof Ionicons>['name'];

function RateRow({
  label,
  value,
  icon,
  accent,
  first,
}: {
  label: string;
  value: string;
  icon: IconName;
  accent: string;
  first: boolean;
}) {
  const { palette } = useAppTheme();
  return (
    <View
      className={`flex-row items-center justify-between gap-3 py-2 ${first ? '' : 'border-t'}`}
      style={first ? undefined : { borderColor: palette.border }}
    >
      <View className="min-w-0 flex-1 flex-row items-center gap-2">
        <Ionicons name={icon} size={14} color={accent} />
        <AppText variant="caption" className="text-[12px]">
          {label}
        </AppText>
      </View>
      <AppText
        variant="body"
        className="text-[13px] font-semibold"
        numberOfLines={1}
        style={{ writingDirection: 'ltr' }}
      >
        {value}
      </AppText>
    </View>
  );
}

function RateCard({
  title,
  icon,
  accent,
  testID,
  children,
}: {
  title: string;
  icon: IconName;
  accent: string;
  testID: string;
  children: ReactNode;
}) {
  return (
    <Card tint={accent} testID={testID}>
      <View className="mb-1 flex-row items-center gap-2">
        <View
          className="h-8 w-8 items-center justify-center rounded-lg"
          style={{ backgroundColor: `${accent}1A`, borderColor: accent, borderWidth: 1, marginStart: -2 }}
        >
          <Ionicons name={icon} size={16} color={accent} />
        </View>
        <AppText variant="heading" className="text-[14px]" style={{ color: accent }}>
          {title}
        </AppText>
      </View>
      {children}
    </Card>
  );
}

/**
 * Read-only market snapshot split into two colour-coded cards: gold and
 * currency. The app never lets users override these values, so savings are
 * always valued from the latest fetched FX and gold prices.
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
    <View className="mb-5">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={expanded ? t.showLess : t.showMore}
        testID="live-rates-toggle"
        onPress={() => setExpanded((value) => !value)}
        className="flex-row items-start gap-3 rounded-2xl border px-3 py-2.5 active:opacity-70"
        style={{ borderColor: palette.border, backgroundColor: palette.surface }}
      >
        <View className="min-w-0 flex-1">
          <AppText variant="heading" className="text-[15px]">
            {t.liveRates}
          </AppText>
          <AppText variant="caption" muted className="mt-0.5 text-[11px] hidden">
            {t.liveRatesHint}
          </AppText>
        </View>
        <View
          className="rounded-full px-2 py-0.5 bg-red-500 text-white animate-bounce"
        >
          <AppText variant="label" className="text-[10px]" style={{ color: palette.surface }}>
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
        rates ? (
          <View className="mt-3 gap-3">
            <RateCard
              title={t.goldRates}
              icon="sparkles"
              accent={COLORS.golden}
              testID="gold-rates-card"
            >
              {goldRows.map((row, index) => (
                <RateRow
                  key={row.karat}
                  label={t.goldKaratPrice.replace('{karat}', String(row.karat))}
                  value={row.value}
                  icon="diamond-outline"
                  accent={COLORS.golden}
                  first={index === 0}
                />
              ))}
            </RateCard>

            <RateCard
              title={t.currencyRates}
              icon="cash"
              accent={COLORS.blue}
              testID="currency-rates-card"
            >
              {currencyRows.map((row, index) => (
                <RateRow
                  key={row.code}
                  label={`1 ${row.code}`}
                  value={row.value}
                  icon="swap-horizontal-outline"
                  accent={COLORS.blue}
                  first={index === 0}
                />
              ))}
            </RateCard>

            <AppText variant="caption" muted className="ms-1 text-[10px]">
              {`${t.ratesUpdated} ${formatTime(rates.fetchedAt)}`}
            </AppText>
          </View>
        ) : (
          <AppText variant="caption" muted className="mt-3">
            {loading ? t.loadingRates : t.ratesUnavailable}
          </AppText>
        )
      ) : null}
    </View>
  );
}
