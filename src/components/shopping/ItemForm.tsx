import { useCallback, type ReactNode } from 'react';
import { View } from 'react-native';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import {
  AppText,
  Card,
  PrimaryButton,
  SegmentedControl,
  StatePanel,
  TextField,
} from '@/components/common';
import { CategoryPicker, UnitPicker } from './Pickers';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import { useFieldError } from '@/hooks/useFieldError';
import type { Category, QuantityUnit } from '@/types';
import type { NoteMode } from '@/utils/noteImages';
import { itemFormSchema, type ItemFormInput, type ItemFormValues } from '@/utils/validation';

interface ItemFormProps {
  categories: Category[];
  initialValues: ItemFormValues;
  isEditing?: boolean;
  submitting: boolean;
  error: string | null;
  onSubmit: (values: ItemFormValues) => void;
  onCancel: () => void;
  /** Pictures of the item's note, shown instead of the text field in image mode. */
  noteImages?: ReactNode;
  /** Which note editor is shown; omit the mode props to always show the text field. */
  noteMode?: NoteMode;
  onNoteModeChange?: (mode: NoteMode) => void;
}

const NOTE_MODES: readonly {
  value: NoteMode;
  icon: 'document-text-outline' | 'image-outline';
}[] = [
  { value: 'text', icon: 'document-text-outline' },
  { value: 'image', icon: 'image-outline' },
];

const fieldLabelClass = 'mb-2 font-medium';

export function ItemForm({
  categories,
  initialValues,
  isEditing = false,
  submitting,
  error,
  onSubmit,
  onCancel,
  noteImages,
  noteMode = 'text',
  onNoteModeChange,
}: ItemFormProps) {
  const t = useStrings();
  const fieldError = useFieldError();
  const { palette } = useAppTheme();
  const form = useForm<ItemFormInput, unknown, ItemFormValues>({
    resolver: zodResolver(itemFormSchema),
    defaultValues: initialValues,
  });
  const productName = useWatch({ control: form.control, name: 'productNameSnapshot' }) ?? '';
  const quantity = useWatch({ control: form.control, name: 'quantity' });
  const unit = useWatch({ control: form.control, name: 'unit' }) ?? 'piece';
  const customUnit = useWatch({ control: form.control, name: 'customUnit' }) ?? '';
  const categoryId = useWatch({ control: form.control, name: 'categoryId' }) ?? 'other';
  const notes = useWatch({ control: form.control, name: 'notes' }) ?? '';
  // Stable callbacks keep the memoized pickers from re-rendering on every
  // keystroke in the text fields above.
  const selectUnit = useCallback(
    (next: QuantityUnit) => form.setValue('unit', next),
    [form],
  );
  const selectCategory = useCallback(
    (next: string) => form.setValue('categoryId', next),
    [form],
  );

  return (
    <View testID={isEditing ? 'edit-item-form' : 'add-item-form'}>
      <Card className="mb-4">
        <TextField
          label={t.productName}
          value={productName}
          onChangeText={(value) => form.setValue('productNameSnapshot', value)}
          onBlur={() => void form.trigger('productNameSnapshot')}
          error={fieldError(form.formState.errors.productNameSnapshot?.message)}
          editable={!isEditing}
          hint={isEditing ? t.productLocked : undefined}
          testID="product-name-input"
        />

        <View className="flex-row gap-3">
          <View className="flex-1">
            <TextField
              label={t.quantity}
              value={quantity === undefined ? '' : String(quantity)}
              onChangeText={(value) => form.setValue('quantity', value)}
              onBlur={() => void form.trigger('quantity')}
              error={fieldError(form.formState.errors.quantity?.message)}
              keyboardType="decimal-pad"
              containerClassName="mb-0"
              testID="quantity-input"
            />
          </View>
        </View>

        <AppText variant="caption" className={`mb-2 mt-4 ${fieldLabelClass}`}>
          {t.unit}
        </AppText>
        <UnitPicker value={unit} onChange={selectUnit} />
        {form.formState.errors.unit?.message ? (
          <AppText variant="caption" className="mt-2" style={{ color: palette.danger }}>
            {form.formState.errors.unit.message}
          </AppText>
        ) : null}

        {unit === 'other' ? (
          <View className="mt-4">
            <TextField
              label={t.customUnit}
              value={customUnit}
              onChangeText={(value) => form.setValue('customUnit', value)}
              onBlur={() => void form.trigger('customUnit')}
              error={fieldError(form.formState.errors.customUnit?.message)}
              containerClassName="mb-0"
              testID="custom-unit-input"
            />
          </View>
        ) : null}
      </Card>

      <Card className="mb-4">
        <AppText variant="caption" className={`mb-3 ${fieldLabelClass}`}>
          {t.category}
        </AppText>
        <CategoryPicker
          categories={categories}
          value={categoryId}
          onChange={selectCategory}
        />
      </Card>

      <Card className="mb-4">
        {onNoteModeChange ? (
          <View className="mb-4 items-start">
            <SegmentedControl
              value={noteMode}
              options={NOTE_MODES.map((mode) => ({
                value: mode.value,
                label: mode.value === 'text' ? t.noteText : t.noteImage,
                icon: mode.icon,
              }))}
              onChange={onNoteModeChange}
              className=""
              scrollable={false}
              size="sm"
              testID="note-mode-picker"
            />
          </View>
        ) : null}
        {onNoteModeChange && noteMode === 'image' && noteImages ? (
          noteImages
        ) : (
          <>
            <TextField
              label={t.notes}
              value={notes}
              onChangeText={(value) => form.setValue('notes', value)}
              onBlur={() => void form.trigger('notes')}
              error={fieldError(form.formState.errors.notes?.message)}
              multiline
              containerClassName="mb-0"
              testID="notes-input"
            />
            {onNoteModeChange ? null : noteImages}
          </>
        )}
      </Card>

      {error ? (
        <StatePanel kind="error" title={t.somethingWrong} message={error} className="mb-4" />
      ) : null}
      <PrimaryButton
        label={t.save}
        icon="checkmark"
        loading={submitting}
        onPress={form.handleSubmit(onSubmit)}
        testID="save-item-button"
      />
      <View className="mt-3">
        <PrimaryButton label={t.cancel} variant="secondary" onPress={onCancel} />
      </View>
    </View>
  );
}
