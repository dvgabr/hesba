import { View } from 'react-native';

import { AppText, IconBadge, IconButton } from '@/components/common';
import { unitLabel } from '@/constants/units';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import type { Category, CurrencyCode } from '@/types';
import { formatMoney } from '@/utils/money';
import type { ParsedQuickAddEntry } from '@/utils/quickAdd';

interface QuickAddEntryCardProps {
  entry: ParsedQuickAddEntry & { correctedFrom?: string };
  index: number;
  /** The catalogue category the entry will land in, when it already exists. */
  category?: Category;
  /** What to show for the category, including the "will be created" wording. */
  categoryLabel: string;
  currency: CurrencyCode;
  onEdit: () => void;
  onRemove: () => void;
}

/**
 * One parsed entry, as it will be saved: name, amount, category and price.
 *
 * Split out of `QuickAddView` so the screen keeps the parsing and the saving,
 * and this stays a card that only renders what it is handed.
 */
export function QuickAddEntryCard({
  entry,
  index,
  category,
  categoryLabel,
  currency,
  onEdit,
  onRemove,
}: QuickAddEntryCardProps) {
  const t = useStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const tint = category?.color ?? palette.primary;
  const hasPrice = entry.totalPriceMinor !== undefined;

  return (
    <View className="flex-row items-start gap-3" testID={`quick-add-entry-${index}`}>
      <IconBadge icon="bag-handle-outline" color={tint} size="sm" />
      <View className="min-w-0 flex-1">
        <AppText variant="heading" className="text-[15px]" numberOfLines={2}>
          {entry.name}
        </AppText>
        {entry.correctedFrom ? (
          <AppText
            variant="caption"
            muted
            className="text-[11px]"
            testID={`quick-add-corrected-${index}`}
          >
            {t.quickAddAutoCorrected.replace('{name}', entry.correctedFrom)}
          </AppText>
        ) : null}
        {entry.note ? (
          <AppText variant="caption" muted className="text-[12px]" numberOfLines={2}>
            {`${t.quickAddNotePrefix} ${entry.note}`}
          </AppText>
        ) : null}
        <AppText variant="caption" muted className="text-[12px]">
          {`${entry.quantity} ${unitLabel(entry.unit, undefined, language)} · ${categoryLabel}`}
        </AppText>
        <AppText
          variant="caption"
          className="mt-0.5 text-[11px]"
          style={{ color: hasPrice ? palette.success : palette.textMuted }}
        >
          {hasPrice ? t.quickAddWillAddEstimate : t.quickAddWillAdd}
        </AppText>
      </View>
      <View className="shrink-0 items-end gap-1">
        {hasPrice ? (
          <AppText variant="heading" style={{ writingDirection: 'ltr' }}>
            {formatMoney(entry.totalPriceMinor ?? 0, currency)}
          </AppText>
        ) : (
          <AppText variant="caption" muted>
            {t.quickAddNoPrice}
          </AppText>
        )}
        <View className="flex-row">
          <IconButton
            icon="pencil-outline"
            label={t.edit}
            size="sm"
            onPress={onEdit}
            testID={`quick-add-edit-${index}`}
          />
          <IconButton
            icon="trash-outline"
            label={t.remove}
            tone="danger"
            size="sm"
            onPress={onRemove}
            testID={`quick-add-remove-${index}`}
          />
        </View>
      </View>
    </View>
  );
}
