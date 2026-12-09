import type { ComponentProps, ReactNode } from 'react';
import { useState } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/common/AppText';
import { Card } from '@/components/common/Card';
import { IconBadge } from '@/components/common/IconBadge';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useIsagha } from '@/hooks/useIsagha';
import { useRates } from '@/hooks/useRates';
import { useStrings } from '@/hooks/useStrings';
import { usePreferencesStore } from '@/store/preferences';
import { COLORS } from '@/theme';
import { CURRENCIES, type CurrencyCode } from '@/types';
import { isaghaVisibleRows, type IsaghaPrice } from '@/utils/isagha';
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
  footer,
  children,
}: {
  title: string;
  icon: IconName;
  accent: string;
  testID: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card tint={accent} testID={testID}>
      <View className="mb-2 flex-row items-center gap-2">
        <IconBadge icon={icon} color={accent} size="sm" />
        <AppText variant="heading" className="min-w-0 flex-1 text-[14px]" style={{ color: accent }}>
          {title}
        </AppText>
      </View>
      {children}
      {footer ?? null}
    </Card>
  );
}

/** One side of the market (sell or buy) with its local-vs-global gap. */
function MarketPrice({
  label,
  value,
  gap,
  direction,
  currency,
}: {
  label: string;
  value: number | null;
  gap: number | null;
  direction: IsaghaPrice['sellGapDirection'];
  currency: IsaghaPrice['currency'];
}) {
  const t = useStrings();
  const { palette } = useAppTheme();
  const gapColor =
    direction === 'positive'
      ? palette.danger
      : direction === 'negative'
        ? palette.success
        : palette.textMuted;

  const price = value === null ? '—' : formatMoney(Math.round(value * 100), currency);

  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${price}`}
      className="min-w-0 flex-1 rounded-lg border  px-2 py-1.5"
      style={{ backgroundColor: palette.surface, borderColor: palette.warning +'2A' }}
    >
      <AppText
        variant="body"
        className="text-[13px] font-semibold"
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        style={{ writingDirection: 'ltr' }}
      >
        {price}
      </AppText>
      {gap === null ? (
        <AppText variant="caption" muted className="mt-0.5 text-[10px]">
          —
        </AppText>
      ) : (
        <View className="mt-0.5 flex-row items-center gap-0.5">
          <Ionicons
            name={direction === 'negative' ? 'caret-down' : 'caret-up'}
            size={9}
            color={gapColor}
          />
          <AppText
            variant="caption"
            className="text-[10px] font-medium"
            numberOfLines={1}
            style={{ color: gapColor, writingDirection: 'ltr' }}
          >
            {`${t.priceGap} ${formatMoney(Math.round(gap * 100), currency)}`}
          </AppText>
        </View>
      )}
    </View>
  );
}

/** A karat, the gold pound or the ounce, as published by the market. */
function MarketRow({ row, first }: { row: IsaghaPrice; first: boolean }) {
  const t = useStrings();
  const { palette } = useAppTheme();
  const unit =
    row.type === 'ounce'
      ? t.goldOunce
      : row.type === 'coin'
        ? t.goldPound
        : t.karatLabel.replace('{karat}', String(row.karat ?? row.unit));
  const change = row.changePercent;
  const changeColor =
    change === null || change === 0
      ? palette.textMuted
      : change > 0
        ? palette.success
        : palette.danger;

  return (
    <View
      className="py-2.5"
      testID={`market-row-${row.unit}`}
      style={
        first
          ? undefined
          : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.border }
      }
    >
      <View className="mb-1.5 flex-row items-center justify-between gap-2">
        <AppText variant="body" className="min-w-0 flex-1 text-[13px] font-semibold">
          {unit}
        </AppText>
        {change === null ? null : (
          <View className="flex-row items-center gap-0.5">
            <Ionicons
              name={change > 0 ? 'caret-up' : change < 0 ? 'caret-down' : 'remove'}
              size={10}
              color={changeColor}
            />
            <AppText
              variant="caption"
              className="text-[11px] font-semibold"
              style={{ color: changeColor, writingDirection: 'ltr' }}
            >
              {`${change > 0 ? '+' : ''}${change.toFixed(2)}%`}
            </AppText>
          </View>
        )}
      </View>
      <View className="flex-row gap-1.5 ">
        <MarketPrice
          label={t.buyPrice}
          value={row.buy}
          gap={row.buyGap}
          direction={row.buyGapDirection}
          currency={row.currency}
        />
        <MarketPrice
          label={t.sellPrice}
          value={row.sell}
          gap={row.sellGap}
          direction={row.sellGapDirection}
          currency={row.currency}
        />
      </View>
    </View>
  );
}

/**
 * Read-only market snapshot. Gold and currency spot rates are split into
 * colour-coded cards, and the Egyptian market (iSagha) is shown first with its
 * own sell/buy prices: those are the numbers a local dealer actually quotes.
 *
 * Collapsed by default: rates are reference data, not part of the savings
 * workflow, so they stay out of the way until the user asks for them.
 */
export function LiveRatesPanel() {
  const t = useStrings();
  const { palette } = useAppTheme();
  const currency = usePreferencesStore((state) => state.currency);
  const { rates, loading } = useRates();
  const {
    prices: market,
    loading: marketLoading,
    enabled: marketEnabled,
    refresh: refreshMarket,
  } = useIsagha();
  const [expanded, setExpanded] = useState(false);
  // Rows the market publishes but this screen does not show (see the helper).
  const marketRows = isaghaVisibleRows(market);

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
        className="flex-row items-center gap-3 rounded-2xl border px-3 py-2.5 active:opacity-70"
        style={{ borderColor: palette.border, backgroundColor: palette.surface }}
      >
        <IconBadge icon="trending-up-outline" color={COLORS.golden} size="sm" />
        <View className="min-w-0 flex-1">
          <AppText variant="heading" className="text-[15px]">
            {t.liveRates}
          </AppText>
          <AppText variant="caption" muted className="mt-0.5 text-[11px]" numberOfLines={1}>
            {marketEnabled
              ? market
                ? `${t.goldMarket} · ${formatTime(market.fetchedAt)}`
                : t.liveRatesHint
              : t.liveRatesSettingShort}
          </AppText>
        </View>
        <View className="flex-row items-center gap-1">
          <View
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: marketEnabled ? palette.success : palette.textMuted }}
          />
          <AppText
            variant="label"
            className="text-[10px]"
            style={{ color: marketEnabled ? palette.success : palette.textMuted }}
          >
            {marketEnabled ? t.live : t.liveRatesOff}
          </AppText>
        </View>
        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={palette.textMuted}
        />
      </Pressable>

      {expanded ? (
        <View className="mt-3 gap-3">
          <RateCard
            title={t.goldMarket}
            icon="storefront-outline"
            accent={COLORS.golden}
            testID="gold-market-card"
            footer={
              <View
                className="mt-1 border-t pt-2"
                style={{ borderTopColor: palette.border }}
              >
                <AppText variant="caption" muted className="text-[10px]">
                  {t.goldMarketNote}
                </AppText>
                <View className="mt-1 flex-row items-center justify-between gap-2">
                  <AppText variant="caption" muted className="min-w-0 flex-1 text-[10px]">
                    {market
                      ? `${t.goldMarketSource} · ${formatTime(market.fetchedAt)}`
                      : !marketEnabled
                        ? t.liveRatesSettingShort
                        : marketLoading
                          ? t.loadingRates
                          : t.ratesUnavailable}
                  </AppText>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.refreshRates}
                    accessibilityState={{ disabled: !marketEnabled }}
                    disabled={!marketEnabled}
                    onPress={refreshMarket}
                    className="min-h-8 flex-row items-center gap-1 rounded-full px-2 py-1 active:opacity-70"
                    style={{
                      backgroundColor: palette.surfaceMuted,
                      opacity: marketEnabled ? 1 : 0.45,
                    }}
                    testID="gold-market-refresh"
                  >
                    <Ionicons name="refresh-outline" size={12} color={palette.textMuted} />
                    <AppText variant="caption" className="text-[10px] font-medium">
                      {t.refreshRates}
                    </AppText>
                  </Pressable>
                </View>
              </View>
            }
          >
            {marketRows.length > 0 ? (
              <>
                {/* One header for the whole table: every row repeats the two
                    prices, so the labels belong to the columns, not the cells. */}
                <View testID="market-header" className="flex-row gap-1.5 pb-1">
                  <View className="min-w-0 flex-1 px-2">
                    <AppText variant="caption" muted className="text-[10px] font-medium">
                      {t.sellPrice}
                    </AppText>
                  </View>
                  <View className="min-w-0 flex-1 px-2">
                    <AppText variant="caption" muted className="text-[10px] font-medium">
                      {t.buyPrice}
                    </AppText>
                  </View>
                </View>
                {marketRows.map((row, index) => (
                  <MarketRow key={row.unit} row={row} first={index === 0} />
                ))}
              </>
            ) : (
              <AppText variant="caption" muted>
                {!marketEnabled
                  ? t.liveRatesSettingShort
                  : marketLoading
                    ? t.loadingRates
                    : t.ratesUnavailable}
              </AppText>
            )}
          </RateCard>

          <RateCard
            title={t.globalGold}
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

          {rates ? (
            <AppText variant="caption" muted className="ms-1 text-[10px]">
              {`${t.ratesUpdated} ${formatTime(rates.fetchedAt)}`}
            </AppText>
          ) : loading ? (
            <AppText variant="caption" muted className="ms-1 text-[10px]">
              {t.loadingRates}
            </AppText>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
