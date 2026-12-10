import { View } from 'react-native';

import { AppText, Card, IconBadge, IconButton } from '@/components/common';
import { ZAKAT_ASSET_META, ZAKAT_LIABILITY_META, ZAKAT_RECIPIENT_META } from '@/constants/zakat';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage } from '@/hooks/useStrings';
import type {
  CurrencyCode,
  ZakatAsset,
  ZakatInclusionReason,
  ZakatLiability,
  ZakatLiabilityBreakdownLine,
  ZakatPayment,
} from '@/types';
import { formatMoney } from '@/utils/money';
import {
  assetTypeLabel,
  formatZakatDate,
  inclusionReasonLabel,
  liabilityReasonLabel,
  liabilityTypeLabel,
  paymentMethodLabel,
  recipientLabel,
} from '../format';
import { useZakatStrings } from '../useZakatStrings';

export function ZakatAssetRow({
  asset,
  valueMinor,
  included,
  reason,
  currency,
  onPress,
  onDelete,
}: {
  asset: ZakatAsset;
  valueMinor: number;
  included: boolean;
  reason: ZakatInclusionReason;
  currency: CurrencyCode;
  onPress: () => void;
  onDelete: () => void;
}) {
  const t = useZakatStrings();
  const { palette } = useAppTheme();
  const meta = ZAKAT_ASSET_META[asset.type];
  const tint = included ? meta.color : palette.textMuted;

  return (
    <Card className="mb-2.5" tint={tint} onPress={onPress} testID={`zakat-asset-${asset.id}`}>
      <View className="flex-row items-center gap-3">
        <IconBadge icon={meta.icon} color={tint} />
        <View className="min-w-0 flex-1">
          <AppText variant="caption" className="font-semibold" numberOfLines={1}>
            {asset.name}
          </AppText>
          <AppText variant="caption" muted className="text-[11px]" numberOfLines={1}>
            {[
              assetTypeLabel(asset.type, t),
              asset.savingsId ? t.fromSavings : null,
              asset.type === 'gold' && asset.grams
                ? `${asset.grams} ${t.grams} · ${asset.karat ?? 24}K`
                : null,
              asset.type === 'silver' && asset.grams
                ? `${asset.grams} ${t.grams}`
                : null,
              asset.debtor,
            ]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
          <AppText
            variant="caption"
            className="mt-0.5 text-[10px] font-medium"
            style={{ color: included ? palette.success : palette.textMuted }}
          >
            {included ? t.included : `${t.excluded} · ${inclusionReasonLabel(reason, t)}`}
          </AppText>
        </View>
        <View className="shrink-0 items-end">
          <AppText variant="heading" className="text-[15px]">
            {formatMoney(valueMinor, currency)}
          </AppText>
          <View className="mt-1 flex-row">
            <IconButton
              icon="pencil-outline"
              label={t.editAsset}
              size="sm"
              filled={false}
              onPress={onPress}
              testID={`edit-zakat-asset-${asset.id}`}
            />
            <IconButton
              icon="trash-outline"
              label={t.delete}
              tone="danger"
              size="sm"
              onPress={onDelete}
              testID={`delete-zakat-asset-${asset.id}`}
            />
          </View>
        </View>
      </View>
    </Card>
  );
}

export function ZakatLiabilityRow({
  liability,
  line,
  currency,
  onPress,
  onDelete,
}: {
  liability: ZakatLiability;
  line?: ZakatLiabilityBreakdownLine;
  currency: CurrencyCode;
  onPress: () => void;
  onDelete: () => void;
}) {
  const t = useZakatStrings();
  const { palette } = useAppTheme();
  const meta = ZAKAT_LIABILITY_META[liability.type];

  return (
    <Card
      className="mb-2.5"
      tint={meta.color}
      onPress={onPress}
      testID={`zakat-liability-${liability.id}`}
    >
      <View className="flex-row items-center gap-3">
        <IconBadge icon={meta.icon} color={meta.color} />
        <View className="min-w-0 flex-1">
          <AppText variant="caption" className="font-semibold" numberOfLines={1}>
            {liability.description}
          </AppText>
          <AppText variant="caption" muted className="text-[11px]" numberOfLines={1}>
            {`${liabilityTypeLabel(liability.type, t)} · ${t.liabilityDue}: ${formatMoney(
              liability.dueMinor,
              currency,
            )}`}
          </AppText>
          {line && line.deducted ? (
            <AppText variant="caption" className="mt-0.5 text-[10px] font-medium" style={{ color: palette.danger }}>
              {`${t.deductedPerPolicy}: − ${formatMoney(line.amountMinor, currency)}${
                line.reason === 'clamped' ? ` · ${liabilityReasonLabel(line.reason, t)}` : ''
              }`}
            </AppText>
          ) : null}
        </View>
        <View className="shrink-0 items-end">
          <AppText variant="heading" className="text-[15px]">
            {formatMoney(liability.totalMinor, currency)}
          </AppText>
          <View className="mt-1 flex-row">
            <IconButton
              icon="pencil-outline"
              label={t.editLiability}
              size="sm"
              filled={false}
              onPress={onPress}
            />
            <IconButton
              icon="trash-outline"
              label={t.delete}
              tone="danger"
              size="sm"
              onPress={onDelete}
            />
          </View>
        </View>
      </View>
    </Card>
  );
}

export function ZakatPaymentRow({
  payment,
  cycleLabel,
  currency,
  onPress,
  onDelete,
}: {
  payment: ZakatPayment;
  cycleLabel?: string;
  currency: CurrencyCode;
  onPress?: () => void;
  onDelete?: () => void;
}) {
  const t = useZakatStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const meta = payment.recipientCategory ? ZAKAT_RECIPIENT_META[payment.recipientCategory] : null;
  const title =
    payment.recipientName ||
    (payment.recipientCategory ? recipientLabel(payment.recipientCategory, language) : null) ||
    paymentMethodLabel(payment.paymentMethod, t);

  const content = (
    <View className="flex-row items-center gap-3">
      <IconBadge icon={meta?.icon ?? 'cash-outline'} color={meta?.color ?? palette.success} />
      <View className="min-w-0 flex-1">
        <AppText variant="caption" className="font-semibold" numberOfLines={1}>
          {title}
        </AppText>
        <AppText variant="caption" muted className="text-[11px]" numberOfLines={1}>
          {[formatZakatDate(payment.paymentDate, language), cycleLabel, payment.advance ? t.advancePayment : null]
            .filter(Boolean)
            .join(' · ')}
        </AppText>
      </View>
      <View className="shrink-0 items-end">
        <AppText variant="caption" className="font-semibold" style={{ color: palette.success }}>
          {formatMoney(payment.amountMinor, currency)}
        </AppText>
        {onDelete ? (
          <IconButton
            icon="trash-outline"
            label={t.delete}
            tone="danger"
            size="sm"
            onPress={onDelete}
            testID={`delete-zakat-payment-${payment.id}`}
          />
        ) : null}
      </View>
    </View>
  );

  if (onPress) {
    return (
      <Card className="mb-2" onPress={onPress} testID={`zakat-payment-${payment.id}`}>
        {content}
      </Card>
    );
  }
  return (
    <Card className="mb-2" testID={`zakat-payment-${payment.id}`}>
      {content}
    </Card>
  );
}

