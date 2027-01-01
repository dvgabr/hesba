import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams, usePathname } from 'expo-router';
import { Switch, View } from 'react-native';
import { useForm, useWatch } from 'react-hook-form';

import {
  AppText,
  BackToHomeButton,
  Card,
  CategoryIcon,
  ConfirmSheet,
  IconBadge,
  PrimaryButton,
  Screen,
  ScreenHeader,
  StatePanel,
  TextField,
} from '@/components/common';
import { CategoryPicker, UnitPicker } from '@/components/shopping';
import {
  ProductFormSection,
  ProductImage,
  ProductImageEditor,
} from '@/components/products';
import { useCategories } from '@/features/categories/useCategories';
import { findDuplicateProductForNames, productDisplayName } from '@/features/products/productMatching';
import { mergeProducts, updateProduct } from '@/features/products/repository';
import { useProducts } from '@/features/products/useProducts';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import { useFieldError } from '@/hooks/useFieldError';
import { friendlyError } from '@/services/errors';
import { deleteNoteImageFiles } from '@/services/local/noteImages';
import { useSessionStore } from '@/store/session';
import type { Product } from '@/types';
import { fromMinor } from '@/utils/money';
import { goBackTo, productDetailHref } from '@/utils/navigation';
import { paramValue } from '@/utils/params';
import { parseProductSynonyms } from '@/utils/productSynonyms';
import {
  productEditFormSchema,
  type ProductEditFormInput,
  type ProductEditFormValues,
} from '@/utils/validation';

/** Minor units back to the two-decimal text the price field expects. */
function priceText(minor: number | undefined): string {
  return minor === undefined ? '' : fromMinor(minor).toFixed(2);
}

/**
 * Edits every stored field of a product: both names, the primary name, the
 * category, the default unit and its custom label, the starting price and the
 * favorite flag. Purchases and price history are keyed by product id, so they
 * follow the product through a rename or a recategorisation.
 */
export default function EditProductScreen() {
  const t = useStrings();
  const language = useLanguage();
  const fieldError = useFieldError();
  const pathname = usePathname();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = paramValue(params.id);
  const { palette } = useAppTheme();
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const uid = useSessionStore((state) => state.session?.uid ?? '');
  const { categories } = useCategories(householdId);
  const { products } = useProducts(householdId);
  const { data: product } = useLocalQuery(
    `product/edit/${id ?? ''}`,
    (data) => data.products.find((row) => row.id === id) ?? null,
    ['products'],
  );
  const [submitting, setSubmitting] = useState(false);
  const [merging, setMerging] = useState(false);
  const [mergeTarget, setMergeTarget] = useState<Product | null>(null);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<ProductEditFormInput, unknown, ProductEditFormValues>({
    resolver: zodResolver(productEditFormSchema),
    defaultValues: {
      name: '',
      nameEn: '',
      nameAr: '',
      synonyms: '',
      categoryId: 'other',
      defaultUnit: 'piece',
      customUnit: '',
      lastKnownPrice: '',
      isFavorite: false,
      notes: '',
    },
  });

  // The product arrives after the first render; fill the form once it does.
  // Only once: adding or removing a note picture rewrites the product row, and
  // the resulting new object used to reset the form under the user's hands and
  // throw away whatever they had typed but not saved yet.
  const filledFrom = useRef<string | null>(null);
  useEffect(() => {
    if (!product || filledFrom.current === product.id) return;
    filledFrom.current = product.id;
    form.reset({
      name: product.name,
      nameEn: product.nameEn ?? '',
      nameAr: product.nameAr ?? '',
      synonyms: (product.synonyms ?? []).join(', '),
      categoryId: product.categoryId,
      defaultUnit: product.defaultUnit,
      customUnit: product.customUnit ?? '',
      lastKnownPrice: priceText(product.lastKnownPriceMinor),
      isFavorite: product.isFavorite === true,
      notes: product.notes ?? '',
    });
  }, [product, form]);

  const name = useWatch({ control: form.control, name: 'name' }) ?? '';
  const nameEn = useWatch({ control: form.control, name: 'nameEn' }) ?? '';
  const nameAr = useWatch({ control: form.control, name: 'nameAr' }) ?? '';
  const synonyms = useWatch({ control: form.control, name: 'synonyms' }) ?? '';
  const categoryId = useWatch({ control: form.control, name: 'categoryId' }) ?? 'other';
  const defaultUnit = useWatch({ control: form.control, name: 'defaultUnit' }) ?? 'piece';
  const customUnit = useWatch({ control: form.control, name: 'customUnit' }) ?? '';
  const lastKnownPrice = useWatch({ control: form.control, name: 'lastKnownPrice' }) ?? '';
  const isFavorite = useWatch({ control: form.control, name: 'isFavorite' }) ?? false;
  const notes = useWatch({ control: form.control, name: 'notes' }) ?? '';

  const duplicate = useMemo(
    () =>
      findDuplicateProductForNames(products, id, [
        name,
        nameEn,
        nameAr,
        ...parseProductSynonyms(synonyms),
      ]),
    [id, name, nameAr, nameEn, products, synonyms],
  );
  const category = useMemo(
    () => categories.find((entry) => entry.id === (product?.categoryId ?? 'other')),
    [categories, product?.categoryId],
  );

  const selectCategory = useCallback((value: string) => form.setValue('categoryId', value), [form]);
  const selectDefaultUnit = useCallback(
    (value: ProductEditFormValues['defaultUnit']) => form.setValue('defaultUnit', value),
    [form],
  );

  const close = () =>
    goBackTo(
      id ? { pathname: '/product/[id]', params: { id } } : '/(tabs)/product',
      { from: pathname },
    );

  const submit = async (values: ProductEditFormValues) => {
    if (!householdId || !uid || !id) {
      setError(t.setupRequired);
      return;
    }
    const existing = findDuplicateProductForNames(products, id, [
      values.name,
      values.nameEn,
      values.nameAr,
      ...(values.synonyms ?? []),
    ]);
    if (existing) {
      setError(null);
      setMergeTarget(existing);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await updateProduct(householdId, uid, id, values);
      close();
    } catch (cause) {
      setError(friendlyError(cause, t.saveError, t.errors));
    } finally {
      setSubmitting(false);
    }
  };

  const confirmMerge = () => {
    if (!householdId || !uid || !id || !mergeTarget || merging) return;
    const targetId = mergeTarget.id;
    setMerging(true);
    setError(null);
    setMergeTarget(null);
    void mergeProducts(householdId, uid, id, targetId)
      .then((result) => {
        // The source product row is gone now; its old picture can be removed.
        if (result.removedProductImage) deleteNoteImageFiles([result.removedProductImage]);
        router.replace(productDetailHref(result.productId));
      })
      .catch((cause) => setError(friendlyError(cause, t.saveError, t.errors)))
      .finally(() => setMerging(false));
  };

  if (!householdId) {
    return (
      <Screen>
        <BackToHomeButton />
        <StatePanel kind="error" title={t.somethingWrong} message={t.setupRequired} />
      </Screen>
    );
  }

  if (!product) {
    return (
      <Screen>
        <BackToHomeButton />
        <StatePanel kind="error" title={t.somethingWrong} message={t.noProducts} />
      </Screen>
    );
  }

  const busy = submitting || merging;

  return (
    <Screen
      testID="edit-product-screen"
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
                disabled={busy}
                onPress={close}
                testID="cancel-product-edit"
              />
            </View>
            <View style={{ flex: 2 }}>
              <PrimaryButton
                label={t.save}
                icon="checkmark"
                size="lg"
                loading={busy}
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
        title={t.editProduct}
        subtitle={product.name}
        eyebrow={t.products}
        action={
          product.imageFileName ? (
            <ProductImage fileName={product.imageFileName} size={44} rounded="lg" />
          ) : category ? (
            <CategoryIcon icon={category.icon} color={category.color} size={44} />
          ) : undefined
        }
      />

      <ProductFormSection
        title={t.productIdentity}
        icon="pricetags-outline"
        testID="product-identity-section"
      >
        <TextField
          label={t.productName}
          value={name}
          onChangeText={(value) => form.setValue('name', value)}
          onBlur={() => void form.trigger('name')}
          error={fieldError(form.formState.errors.name?.message)}
          icon="basket-outline"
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

      {duplicate ? (
        <Card className="mb-4" tint={palette.warning} testID="merge-product-card">
          <View className="flex-row items-start gap-3">
            <IconBadge icon="git-merge-outline" color={palette.warning} />
            <View className="min-w-0 flex-1">
              <AppText variant="heading" className="text-[15px]">
                {t.mergeProductTitle}
              </AppText>
              <AppText variant="caption" muted className="mt-1">
                {t.mergeProductHint.replace(
                  '{name}',
                  productDisplayName(duplicate, language),
                )}
              </AppText>
              <View className="mt-3">
                <PrimaryButton
                  label={t.mergeProduct}
                  icon="git-merge-outline"
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onPress={() => setMergeTarget(duplicate)}
                  testID="merge-product-button"
                />
              </View>
            </View>
          </View>
        </Card>
      ) : null}

      <ProductFormSection title={t.category} icon="grid-outline">
        <CategoryPicker categories={categories} value={categoryId} onChange={selectCategory} />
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

      <ProductFormSection title={t.productPricing} icon="cash-outline">
        <TextField
          label={`${t.lastKnownPrice} (${t.optional})`}
          value={lastKnownPrice}
          onChangeText={(value) => form.setValue('lastKnownPrice', value)}
          onBlur={() => void form.trigger('lastKnownPrice')}
          error={fieldError(form.formState.errors.lastKnownPrice?.message)}
          hint={t.lastKnownPriceHint}
          keyboardType="decimal-pad"
          direction="ltr"
          icon="pricetag-outline"
          testID="product-price-input"
        />
        <View
          className="flex-row items-center justify-between gap-3 rounded-xl px-3 py-3"
          style={{ backgroundColor: palette.surfaceMuted }}
        >
          <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
            <IconBadge
              icon={isFavorite ? 'star' : 'star-outline'}
              size="sm"
              color={palette.warning}
            />
            <AppText variant="caption" className="font-medium">
              {t.favoriteProduct}
            </AppText>
          </View>
          <Switch
            value={isFavorite}
            onValueChange={(value) => form.setValue('isFavorite', value)}
            trackColor={{ false: palette.border, true: `${palette.primary}88` }}
            thumbColor={isFavorite ? palette.primary : palette.surface}
            accessibilityLabel={t.favoriteProduct}
            testID="product-favorite-switch"
          />
        </View>
      </ProductFormSection>

      <ProductFormSection title={t.productMediaNotes} icon="images-outline">
        <ProductImageEditor productId={product.id} fileName={product.imageFileName} />
        <View className="mt-4">
          <TextField
            label={`${t.productNotes} (${t.optional})`}
            value={notes}
            onChangeText={(value) => form.setValue('notes', value)}
            onBlur={() => void form.trigger('notes')}
            error={fieldError(form.formState.errors.notes?.message)}
            multiline
            containerClassName="mb-0"
            testID="product-notes-input"
          />
        </View>
      </ProductFormSection>

      <ConfirmSheet
        visible={mergeTarget !== null}
        title={t.mergeProductTitle}
        message={
          mergeTarget
            ? t.mergeProductMessage
                .replace('{source}', product.name)
                .replace('{target}', productDisplayName(mergeTarget, language))
            : ''
        }
        confirmLabel={t.mergeProduct}
        icon="git-merge-outline"
        destructive={false}
        onConfirm={confirmMerge}
        onClose={() => setMergeTarget(null)}
        testID="confirm-merge-product"
      />
    </Screen>
  );
}
