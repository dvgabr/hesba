import { View } from 'react-native';

import { AppText, PrimaryButton, TextField } from '@/components/common';
import { UnitPicker } from '@/components/shopping';
import { EDITABLE_UNITS, type QuickAddDraftState } from '@/features/quick-add/draft';
import type { CategorySuggestion, ProductSuggestion } from '@/features/quick-add/matching';
import { QuickAddCategorySuggestions } from '@/features/quick-add/components/QuickAddCategorySuggestions';
import { QuickAddSuggestions } from '@/features/quick-add/components/QuickAddSuggestions';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import type { CurrencyCode } from '@/types';

interface QuickAddEntryFormProps {
  draft: QuickAddDraftState;
  error: string | null;
  currency: CurrencyCode;
  suggestions: readonly ProductSuggestion[];
  categorySuggestions: readonly CategorySuggestion[];
  onChange: (patch: Partial<QuickAddDraftState>) => void;
  onPickSuggestion: (suggestion: ProductSuggestion) => void;
  onPickCategorySuggestion: (suggestion: CategorySuggestion) => void;
  onSave: () => void;
  onCancel: () => void;
}

/**
 * The in-place editor for one parsed entry.
 *
 * It owns the fields and nothing else: the screen decides what a saved draft
 * means, so the same form could edit a structured entry or a parsed one.
 */
export function QuickAddEntryForm({
  draft,
  error,
  currency,
  suggestions,
  categorySuggestions,
  onChange,
  onPickSuggestion,
  onPickCategorySuggestion,
  onSave,
  onCancel,
}: QuickAddEntryFormProps) {
  const t = useStrings();
  const { palette } = useAppTheme();

  return (
    <View
      className="gap-3 rounded-xl border p-3"
      style={{ borderColor: palette.border }}
      testID="quick-add-edit-form"
    >
      <TextField
        label={t.productName}
        value={draft.name}
        onChangeText={(value) => onChange({ name: value })}
        containerClassName="mb-0"
        testID="quick-add-edit-name"
      />
      <QuickAddSuggestions
        suggestions={suggestions}
        currency={currency}
        onPick={onPickSuggestion}
        className=""
      />
      <TextField
        label={t.quickAddNoteLabel}
        value={draft.note}
        onChangeText={(value) => onChange({ note: value })}
        placeholder={t.quickAddNoteHint}
        containerClassName="mb-0"
        testID="quick-add-edit-note"
      />
      <View className="flex-row gap-3">
        <View className="flex-1">
          <TextField
            label={t.quantity}
            value={draft.quantity}
            onChangeText={(value) => onChange({ quantity: value })}
            keyboardType="decimal-pad"
            containerClassName="mb-0"
            testID="quick-add-edit-quantity"
          />
        </View>
        <View className="flex-1">
          <TextField
            label={t.quickAddPriceLabel}
            value={draft.price}
            onChangeText={(value) => onChange({ price: value })}
            keyboardType="decimal-pad"
            containerClassName="mb-0"
            testID="quick-add-edit-price"
          />
        </View>
      </View>
      <TextField
        label={t.quickAddCategoryLabel}
        value={draft.categoryName}
        onChangeText={(value) => onChange({ categoryName: value })}
        hint={t.quickAddCategoryHint}
        containerClassName="mb-0"
        testID="quick-add-edit-category"
      />
      <QuickAddCategorySuggestions
        suggestions={categorySuggestions}
        onPick={onPickCategorySuggestion}
      />
      <View>
        <AppText variant="caption" className="mb-2">
          {t.unit}
        </AppText>
        <UnitPicker
          units={EDITABLE_UNITS}
          value={draft.unit}
          onChange={(unit) => onChange({ unit })}
        />
      </View>
      {error ? (
        <AppText variant="caption" style={{ color: palette.danger }}>
          {error}
        </AppText>
      ) : null}
      <View className="flex-row gap-2">
        <View className="flex-1">
          <PrimaryButton label={t.save} size="sm" onPress={onSave} testID="quick-add-edit-save" />
        </View>
        <View className="flex-1">
          <PrimaryButton
            label={t.cancel}
            size="sm"
            variant="secondary"
            onPress={onCancel}
            testID="quick-add-edit-cancel"
          />
        </View>
      </View>
    </View>
  );
}
