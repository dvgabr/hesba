import { useEffect, useState } from 'react';

import { Pressable, View } from 'react-native';

import { AppText } from '@/components/common/AppText';
import { Card } from '@/components/common/Card';
import { TextField } from '@/components/common/TextField';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useRates } from '@/hooks/useRates';
import { useStrings } from '@/hooks/useStrings';
import { usePreferencesStore } from '@/store/preferences';
import { formatMoney, fromMinor } from '@/utils/money';
import { goldGramPriceMinor } from '@/utils/rates';

function formatUsdRate(value: number | undefined): string {
  return value && value > 0 ? String(Number(value.toFixed(4))) : '';
}

function formatGoldPrice(minor: number | undefined): string {
  return minor && minor > 0 ? fromMinor(minor).toFixed(2) : '';
}

/** Returns `null` to clear an override, `undefined` for an incomplete value. */
function parseDecimal(raw: string, maxDecimals: number): number | null | undefined {
  const text = raw.trim();
  if (!text) return null;
  const pattern = new RegExp(`^\\d+(?:\\.\\d{0,${maxDecimals}})?$`);
  if (!pattern.test(text)) return undefined;
  const value = Number(text);
  return value > 0 ? value : undefined;
}

function RateBadge({ manual }: { manual: boolean }) {
  const { palette } = useAppTheme();
  const t = useStrings();
  return (
    <AppText
      variant="label"
      className="text-[10px]"
      style={{ color: manual ? palette.primary : palette.textMuted }}
    >
      {manual ? t.manual : t.live}
    </AppText>
  );
}

/**
 * User-set USD and 24k gold prices. Values are stored per display currency and
 * applied on top of the fetched snapshot, so every savings value updates as
 * soon as a field changes and clearing a field restores the market rate.
 */
export function LiveRatesEditor() {
  const t = useStrings();
  const { palette } = useAppTheme();
  const currency = usePreferencesStore((state) => state.currency);
  const manual = usePreferencesStore((state) => state.manualRates[currency]);
  const setUsdRate = usePreferencesStore((state) => state.setManualUsdRate);
  const setGoldPrice = usePreferencesStore((state) => state.setManualGoldPrice);
  const { rates } = useRates();

  const liveUsdRate = rates?.usdRates[currency];
  const liveGoldMinor = rates ? goldGramPriceMinor(rates, currency, 24) : undefined;
  const [focused, setFocused] = useState<'usd' | 'gold' | null>(null);
  const [usdDraft, setUsdDraft] = useState(() => formatUsdRate(manual?.usdRate ?? liveUsdRate));
  const [goldDraft, setGoldDraft] = useState(() =>
    formatGoldPrice(manual?.goldGramPriceMinor ?? liveGoldMinor),
  );

  useEffect(() => {
    if (focused !== 'usd') setUsdDraft(formatUsdRate(manual?.usdRate ?? liveUsdRate));
  }, [currency, focused, liveUsdRate, manual?.usdRate]);

  useEffect(() => {
    if (focused !== 'gold') setGoldDraft(formatGoldPrice(manual?.goldGramPriceMinor ?? liveGoldMinor));
  }, [currency, focused, liveGoldMinor, manual?.goldGramPriceMinor]);

  const changeUsd = (raw: string) => {
    setUsdDraft(raw);
    const parsed = parseDecimal(raw, 4);
    if (parsed === null || parsed !== undefined) setUsdRate(currency, parsed ?? undefined);
  };

  const changeGold = (raw: string) => {
    setGoldDraft(raw);
    const parsed = parseDecimal(raw, 2);
    if (parsed === null || parsed !== undefined) {
      setGoldPrice(currency, parsed === null ? undefined : Math.round(parsed * 100));
    }
  };

  const useLive = (field: 'usd' | 'gold') => {
    if (field === 'usd') setUsdRate(currency, undefined);
    else setGoldPrice(currency, undefined);
  };

  return (
    <Card className="mb-5" tint={palette.primary}>
      <View className="mb-3 flex-row items-center justify-between gap-2">
        <View className="min-w-0 flex-1 flex-row items-center gap-2">
          <AppText variant="heading">{t.liveRates}</AppText>
        </View>
        <AppText variant="caption" muted className="text-[10px]" numberOfLines={1}>
          {t.manualRatesHint}
        </AppText>
      </View>

      <View className="mb-3">
        <View className="mb-1.5 flex-row items-center justify-between gap-2">
          <AppText variant="caption" className="font-medium">
            {t.dollarRate}
          </AppText>
          <View className="flex-row items-center gap-2">
            <RateBadge manual={manual?.usdRate !== undefined} />
            {manual?.usdRate !== undefined ? (
              <Pressable onPress={() => useLive('usd')} hitSlop={6} testID="use-live-usd-rate">
                <AppText variant="caption" accent className="text-[11px] font-semibold">
                  {t.useLive}
                </AppText>
              </Pressable>
            ) : null}
          </View>
        </View>
        <TextField
          label={`1 USD = ${currency}`}
          value={usdDraft}
          onChangeText={changeUsd}
          onFocus={() => setFocused('usd')}
          onBlur={() => setFocused(null)}
          keyboardType="decimal-pad"
          direction="ltr"
          containerClassName="mb-0"
          testID="live-usd-rate-input"
        />
      </View>

      <View>
        <View className="mb-1.5 flex-row items-center justify-between gap-2">
          <AppText variant="caption" className="font-medium">
            {t.goldRate}
          </AppText>
          <View className="flex-row items-center gap-2">
            <RateBadge manual={manual?.goldGramPriceMinor !== undefined} />
            {manual?.goldGramPriceMinor !== undefined ? (
              <Pressable onPress={() => useLive('gold')} hitSlop={6} testID="use-live-gold-rate">
                <AppText variant="caption" accent className="text-[11px] font-semibold">
                  {t.useLive}
                </AppText>
              </Pressable>
            ) : null}
          </View>
        </View>
        <TextField
          label={`${t.goldGramPrice} (${currency})`}
          value={goldDraft}
          onChangeText={changeGold}
          onFocus={() => setFocused('gold')}
          onBlur={() => setFocused(null)}
          keyboardType="decimal-pad"
          direction="ltr"
          containerClassName="mb-0"
          testID="live-gold-rate-input"
        />
        {liveGoldMinor !== undefined ? (
          <AppText variant="caption" muted className="mt-1 text-[10px]">
            {`${t.marketGoldPrice}: ${formatMoney(liveGoldMinor, currency as CurrencyCode)} / ${t.gramShort}`}
          </AppText>
        ) : null}
      </View>
    </Card>
  );
}
