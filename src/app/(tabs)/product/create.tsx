import { useCallback, useEffect, useState } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams, usePathname } from 'expo-router';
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
import { ProductFormSection } from '@/components/products';
import { useCategories } from '@/features/categories/useCategories';
import { createProduct } from '@/features/products/repository';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import { useFieldError } from '@/hooks/useFieldError';
import { friendlyError } from '@/services/errors';
import { paramValue } from '@/utils/params';
import { goBackTo } from '@/utils/navigation';
import {
  productFormSchema,
  type ProductFormInput,
  type ProductFormValues,
} from '@/utils/validation';
import { useSessionStore } from '@/store/session';

export default function CreateProductScreen() {
  const t = useStrings();
  const { palette } = useAppTheme();
  const fieldError = useFieldError();
  const pathname = usePathname();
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
      synonyms: '',
      categoryId: categories[0]?.id ?? 'other',
      defaultUnit: 'piece',
      customUnit: '',
    },
  });
  const name = useWatch({ control: form.control, name: 'name' }) ?? '';
  const nameEn = useWatch({ control: form.control, name: 'nameEn' }) ?? '';
  const nameAr = useWatch({ control: form.control, name: 'nameAr' }) ?? '';
  const synonyms = useWatch({ control: form.control, name: 'synonyms' }) ?? '';
  const categoryId = useWatch({ control: form.control, name: 'categoryId' }) ?? 'other';
  const defaultUnit = useWatch({ control: form.control, name: 'defaultUnit' }) ?? 'piece';
  const customUnit = useWatch({ control: form.control, name: 'customUnit' }) ?? '';

  // Stable handlers let the memoized pickers skip re-renders while the user
  // types in the name fields.
  const selectCategory = useCallback(
    (value: string) => form.setValue('categoryId', value),
    [form],
  );
  const selectDefaultUnit = useCallback(
    (value: ProductFormValues['defaultUnit']) => form.setValue('defaultUnit', value),
    [form],
  );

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

  const close = () =>
    goBackTo(
      listId ? { pathname: '/list/add-item', params: { listId } } : '/(tabs)/product',
      { from: pathname },
    );

  if (!householdId) {
    return (
      <Screen>
        <BackToHomeButton />
        <StatePanel kind="error" title={t.somethingWrong} message={t.setupRequired} />
      </Screen>
    );
  }

  return (
    <Screen
      testID="create-product-screen"
      footer={
        <View>
          {error ? (
            <View
              className="mb-2 flex-row items-start gap-2 rounded-xl border px-3 py-2"
              style={{
                backgroundColor: `${palette.danger}0D`,
                borderColor: `${palette.danger}55`,
              }}
            >
              <Ionicons
                name="alert-circle-outline"
                size={16}
                color={palette.danger}
                style={{ marginTop: 1 }}
              />
              <AppText
                variant="caption"
                className="flex-1"
                style={{ color: palette.danger }}
                numberOfLines={3}
              >
                {error}
              </AppText>
            </View>
          ) : null}
          <View className="flex-row gap-3">
            <View className="flex-1">
              <PrimaryButton
                label={t.cancel}
                variant="secondary"
                size="lg"
                disabled={submitting}
                onPress={close}
                testID="cancel-product-create"
              />
            </View>
            <View style={{ flex: 2 }}>
              <PrimaryButton
                label={t.save}
                icon="checkmark"
                size="lg"
                loading={submitting}
                onPress={form.handleSubmit(submit)}
                testID="save-product-button"
              />
            </View>
          </View>
        </View>
      }
    >
      <BackToHomeButton />
      <ScreenHeader
        title={t.createProduct}
        subtitle={t.productNameHint}
        eyebrow={t.products}
      />

      <ProductFormSection title={t.productIdentity} icon="pricetags-outline">
        <TextField
          label={t.productName}
          value={name}
          onChangeText={(value) => form.setValue('name', value)}
          onBlur={() => void form.trigger('name')}
          error={fieldError(form.formState.errors.name?.message)}
          icon="basket-outline"
          autoFocus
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

        <TextField
          label={`${t.productSynonyms} (${t.optional})`}
          value={synonyms}
          onChangeText={(value) => form.setValue('synonyms', value)}
          onBlur={() => void form.trigger('synonyms')}
          error={fieldError(form.formState.errors.synonyms?.message)}
          hint={t.productSynonymsHint}
          icon="pricetags-outline"
          containerClassName="mb-0"
          testID="product-synonyms-input"
        />
      </ProductFormSection>

      <ProductFormSection title={t.category} icon="grid-outline">
        <CategoryPicker
          categories={categories}
          value={categoryId}
          onChange={selectCategory}
        />
      </ProductFormSection>

      <ProductFormSection title={t.defaultUnit} icon="cube-outline">
        <UnitPicker value={defaultUnit} onChange={selectDefaultUnit} />

        {defaultUnit === 'other' ? (
          <View className="mt-4">
            <TextField
              label={t.customUnit}
              value={customUnit}
              onChangeText={(value) => form.setValue('customUnit', value)}
              onBlur={() => void form.trigger('customUnit')}
              error={fieldError(form.formState.errors.customUnit?.message)}
              containerClassName="mb-0"
              testID="product-custom-unit-input"
            />
          </View>
        ) : null}
      </ProductFormSection>
    </Screen>
  );
}
