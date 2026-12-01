import { useEffect, useState } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useForm, useWatch } from 'react-hook-form';

import {
  AppText,
  BackToHomeButton,
  PrimaryButton,
  Screen,
  ScreenHeader,
  StatePanel,
  TextField,
} from '@/components/common';
import { CategoryPicker, UnitPicker } from '@/components/shopping';
import { useCategories } from '@/features/categories/useCategories';
import { createProduct } from '@/features/products/repository';
import { useStrings } from '@/hooks/useStrings';
import { friendlyError } from '@/services/errors';
import { paramValue } from '@/utils/params';
import {
  productFormSchema,
  type ProductFormInput,
  type ProductFormValues,
} from '@/utils/validation';
import { useSessionStore } from '@/store/session';

export default function CreateProductScreen() {
  const t = useStrings();
  const params = useLocalSearchParams<{ listId?: string | string[]; name?: string | string[] }>();
  const listId = paramValue(params.listId);
  const initialName = paramValue(params.name) ?? '';
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const uid = useSessionStore((state) => state.session?.uid ?? '');
  const { categories } = useCategories(householdId);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<ProductFormInput, unknown, ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: {
      name: initialName,
      nameEn: '',
      nameAr: '',
      categoryId: categories[0]?.id ?? 'other',
      defaultUnit: 'piece',
      customUnit: '',
    },
  });
  const name = useWatch({ control: form.control, name: 'name' }) ?? '';
  const nameEn = useWatch({ control: form.control, name: 'nameEn' }) ?? '';
  const nameAr = useWatch({ control: form.control, name: 'nameAr' }) ?? '';
  const categoryId = useWatch({ control: form.control, name: 'categoryId' }) ?? 'other';
  const defaultUnit = useWatch({ control: form.control, name: 'defaultUnit' }) ?? 'piece';
  const customUnit = useWatch({ control: form.control, name: 'customUnit' }) ?? '';

  useEffect(() => {
    if (categories.length > 0 && form.getValues('categoryId') === 'other') {
      form.setValue('categoryId', categories[0]!.id);
    }
  }, [categories, form]);

  const submit = async (values: ProductFormValues) => {
    if (!householdId || !uid) {
      setError(t.setupRequired);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const { productId } = await createProduct(householdId, uid, values);
      if (listId) {
        router.replace({ pathname: '/list/add-item', params: { listId, productId } });
      } else {
        router.replace({ pathname: '/product/[id]', params: { id: productId } });
      }
    } catch (cause) {
      setError(friendlyError(cause, t.saveError));
    } finally {
      setSubmitting(false);
    }
  };

  if (!householdId) {
    return (
      <Screen>
        <BackToHomeButton />
        <StatePanel kind="error" title={t.somethingWrong} message={t.setupRequired} />
      </Screen>
    );
  }

  return (
    <Screen testID="create-product-screen">
      <BackToHomeButton />
      <ScreenHeader title={t.createProduct} subtitle={t.productNameHint} />

      <TextField
        label={t.productName}
        value={name}
        onChangeText={(value) => form.setValue('name', value)}
        onBlur={() => void form.trigger('name')}
        error={form.formState.errors.name?.message}
        testID="product-name-input"
      />

      <TextField
        label={`${t.productNameEn} (${t.optional})`}
        value={nameEn}
        onChangeText={(value) => form.setValue('nameEn', value)}
        direction="ltr"
        autoCapitalize="words"
        testID="product-name-en-input"
      />

      <TextField
        label={`${t.productNameAr} (${t.optional})`}
        value={nameAr}
        onChangeText={(value) => form.setValue('nameAr', value)}
        direction="rtl"
        testID="product-name-ar-input"
      />

      <AppText variant="caption" muted className="mb-2">{t.category}</AppText>
      <View className="mb-4">
        <CategoryPicker categories={categories} value={categoryId} onChange={(value) => form.setValue('categoryId', value)} />
      </View>

      <AppText variant="caption" muted className="mb-2">{t.defaultUnit}</AppText>
      <View className="mb-4">
        <UnitPicker value={defaultUnit} onChange={(value) => form.setValue('defaultUnit', value)} />
      </View>

      {defaultUnit === 'other' ? (
        <TextField
          label={t.customUnit}
          value={customUnit}
          onChangeText={(value) => form.setValue('customUnit', value)}
          onBlur={() => void form.trigger('customUnit')}
          error={form.formState.errors.customUnit?.message}
          testID="product-custom-unit-input"
        />
      ) : null}

      {error ? <StatePanel kind="error" title={t.somethingWrong} message={error} className="mb-4" /> : null}
      <PrimaryButton label={t.save} loading={submitting} onPress={form.handleSubmit(submit)} testID="save-product-button" />
      <View className="mt-3">
        <PrimaryButton label={t.cancel} variant="secondary" onPress={() => router.back()} />
      </View>
    </Screen>
  );
}
