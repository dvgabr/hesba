import { View } from 'react-native';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { AppText, PrimaryButton, StatePanel, TextField } from '@/components/common';
import { CategoryPicker, UnitPicker } from './Pickers';
import { useStrings } from '@/hooks/useStrings';
import type { Category } from '@/types';
import { itemFormSchema, type ItemFormInput, type ItemFormValues } from '@/utils/validation';

interface ItemFormProps {
  categories: Category[];
  initialValues: ItemFormValues;
  isEditing?: boolean;
  submitting: boolean;
  error: string | null;
  onSubmit: (values: ItemFormValues) => void;
  onCancel: () => void;
}

export function ItemForm({
  categories,
  initialValues,
  isEditing = false,
  submitting,
  error,
  onSubmit,
  onCancel,
}: ItemFormProps) {
  const t = useStrings();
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

  return (
    <View testID={isEditing ? 'edit-item-form' : 'add-item-form'}>
      <TextField
        label={t.productName}
        value={productName}
        onChangeText={(value) => form.setValue('productNameSnapshot', value)}
        onBlur={() => void form.trigger('productNameSnapshot')}
        error={form.formState.errors.productNameSnapshot?.message}
        editable={!isEditing}
        testID="product-name-input"
      />
      {isEditing ? <AppText variant="caption" muted className="-mt-2 mb-4">{t.productLocked}</AppText> : null}

      <TextField
        label={t.quantity}
        value={quantity === undefined ? '' : String(quantity)}
        onChangeText={(value) => form.setValue('quantity', value)}
        onBlur={() => void form.trigger('quantity')}
        error={form.formState.errors.quantity?.message}
        keyboardType="decimal-pad"
        testID="quantity-input"
      />

      <AppText variant="caption" muted className="mb-2">{t.unit}</AppText>
      <View className="mb-4">
        <UnitPicker value={unit} onChange={(value) => form.setValue('unit', value)} />
      </View>
      {form.formState.errors.unit?.message ? (
        <AppText variant="caption" className="mb-3" style={{ color: '#C53D3D' }}>
          {form.formState.errors.unit.message}
        </AppText>
      ) : null}

      {unit === 'other' ? (
        <TextField
          label={t.customUnit}
          value={customUnit}
          onChangeText={(value) => form.setValue('customUnit', value)}
          onBlur={() => void form.trigger('customUnit')}
          error={form.formState.errors.customUnit?.message}
          testID="custom-unit-input"
        />
      ) : null}

      <AppText variant="caption" muted className="mb-2">{t.category}</AppText>
      <View className="mb-4">
        <CategoryPicker categories={categories} value={categoryId} onChange={(value) => form.setValue('categoryId', value)} />
      </View>

      <TextField
        label={t.notes}
        value={notes}
        onChangeText={(value) => form.setValue('notes', value)}
        onBlur={() => void form.trigger('notes')}
        error={form.formState.errors.notes?.message}
        testID="notes-input"
      />

      {error ? <StatePanel kind="error" title={t.somethingWrong} message={error} className="mb-4" /> : null}
      <PrimaryButton label={t.save} loading={submitting} onPress={form.handleSubmit(onSubmit)} testID="save-item-button" />
      <View className="mt-3">
        <PrimaryButton label={t.cancel} variant="secondary" onPress={onCancel} />
      </View>
    </View>
  );
}
