import { useState } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useForm, useWatch } from 'react-hook-form';

import { AppText, BackToHomeButton, PrimaryButton, Screen, StatePanel, TextField } from '@/components/common';
import { useCategories } from '@/features/categories/useCategories';
import { categoryName } from '@/features/categories/repository';
import { assertCanFinalizePurchase, canFinalizePurchase } from '@/features/purchases/purchasePolicy';
import { createPurchaseIntent } from '@/features/purchases/repository';
import { usePurchaseIntents } from '@/features/purchases/usePurchaseIntents';
import { useProducts } from '@/features/products/useProducts';
import { useListDetails } from '@/features/shopping-lists/useListDetails';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import { friendlyError } from '@/services/errors';
import { unitLabel } from '@/constants/units';
import type {
  Product,
  PurchaseIntent,
  PurchaseOutcome,
  ShoppingListItem,
  ShoppingList,
  UserRole,
} from '@/types';
import { fromMinor } from '@/utils/money';
import { paramValue } from '@/utils/params';
import {
  purchaseFormSchema,
  type PurchaseFormInput,
  type PurchaseFormValues,
} from '@/utils/validation';
import { useSessionStore } from '@/store/session';

const OUTCOMES: readonly PurchaseOutcome[] = ['purchased', 'partially_purchased', 'unavailable'];

interface PurchaseFormProps {
  householdId: string;
  uid: string;
  role: UserRole;
  list: ShoppingList;
  item: ShoppingListItem;
  product?: Product;
  categoryLabel?: string;
  intents: PurchaseIntent[];
}

function PurchaseForm({ householdId, uid, role, list, item, product, categoryLabel, intents }: PurchaseFormProps) {
  const t = useStrings();
  const { palette } = useAppTheme();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const estimatedMinor = product?.lastKnownPriceMinor !== undefined
    ? product.lastKnownPriceMinor * item.quantity
    : undefined;
  const estimatedPrice = estimatedMinor !== undefined ? fromMinor(estimatedMinor).toFixed(2) : '';

  const form = useForm<PurchaseFormInput, unknown, PurchaseFormValues>({
    resolver: zodResolver(purchaseFormSchema),
    defaultValues: {
      outcome: 'purchased',
      quantity: String(item.quantity),
      totalPrice: estimatedPrice,
      storeName: '',
      notes: '',
    },
  });
  const outcome = useWatch({ control: form.control, name: 'outcome' }) ?? 'purchased';
  const quantity = useWatch({ control: form.control, name: 'quantity' }) ?? '';
  const totalPrice = useWatch({ control: form.control, name: 'totalPrice' }) ?? '';
  const storeName = useWatch({ control: form.control, name: 'storeName' }) ?? '';
  const notes = useWatch({ control: form.control, name: 'notes' }) ?? '';

  const pending = intents.some((intent) => intent.status === 'pending' || intent.status === 'processed');
  const failed = intents.find((intent) => intent.status === 'failed');
  const unavailable = outcome === 'unavailable';

  const chooseOutcome = (value: PurchaseOutcome) => {
    form.setValue('outcome', value);
    if (value === 'unavailable') {
      form.setValue('quantity', '0');
      form.setValue('totalPrice', '0');
    } else {
      form.setValue('quantity', String(item.quantity));
      form.setValue('totalPrice', estimatedPrice || (form.getValues('totalPrice') === '0' ? '' : form.getValues('totalPrice')));
    }
  };

  const submit = async (values: PurchaseFormValues) => {
    setSubmitting(true);
    setError(null);
    setSaved(false);
    try {
      assertCanFinalizePurchase(role, list.status, item.status);
      await createPurchaseIntent(householdId, uid, { listId: list.id, item, values });
      setSaved(true);
    } catch (cause) {
      setError(friendlyError(cause, t.saveError));
    } finally {
      setSubmitting(false);
    }
  };

  const outcomeLabel = (value: PurchaseOutcome) => {
    if (value === 'partially_purchased') return t.partiallyPurchased;
    if (value === 'unavailable') return t.unavailable;
    return t.purchased;
  };

  return (
    <Screen testID="purchase-screen">
      <BackToHomeButton />
      <AppText variant="title" className="mb-2">{t.finalizePurchase}</AppText>
      <AppText variant="caption" muted className="mb-1">
        {`${item.productNameSnapshot} · ${item.quantity} ${unitLabel(item.unit, item.customUnit)}`}
      </AppText>
      {categoryLabel ? (
        <AppText variant="caption" muted className="mb-6">{categoryLabel}</AppText>
      ) : (
        <View className="mb-6" />
      )}

      {error ? <StatePanel kind="error" title={t.somethingWrong} message={error} className="mb-4" /> : null}
      {saved ? <StatePanel kind="neutral" title={t.purchaseSaved} message={t.purchasePending} className="mb-4" /> : null}
      {pending ? <StatePanel kind="loading" title={t.syncing} message={t.purchasePending} className="mb-4" /> : null}
      {failed && !pending ? (
        <StatePanel kind="error" title={t.purchaseFailed} message={failed.error ?? t.saveError} className="mb-4" />
      ) : null}

      <AppText variant="caption" muted className="mb-2">{t.chooseOutcome}</AppText>
      <View className="mb-5 flex-row flex-wrap gap-2" testID="purchase-outcome-picker">
        {OUTCOMES.map((value) => {
          const selected = outcome === value;
          return (
            <Pressable
              key={value}
              accessibilityRole="button"
              disabled={pending || saved}
              onPress={() => chooseOutcome(value)}
              className="rounded-full border px-3 py-2"
              style={{
                borderColor: selected ? palette.primary : palette.border,
                backgroundColor: selected ? `${palette.primary}1F` : palette.surface,
              }}
            >
              <AppText variant="caption" style={{ color: selected ? palette.primary : palette.text }}>
                {outcomeLabel(value)}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <View className="mb-4 flex-row justify-between">
        <AppText variant="caption" muted>{t.requestedQuantity}</AppText>
        <AppText variant="caption">
          {`${item.quantity} ${unitLabel(item.unit, item.customUnit)}`}
        </AppText>
      </View>

      <TextField
        label={t.purchasedQuantity}
        value={quantity}
        onChangeText={(value) => form.setValue('quantity', value)}
        onBlur={() => void form.trigger('quantity')}
        error={form.formState.errors.quantity?.message}
        keyboardType="decimal-pad"
        editable={!unavailable && !pending && !saved}
        testID="purchase-quantity-input"
      />
      <TextField
        label={t.actualPrice}
        value={totalPrice}
        onChangeText={(value) => form.setValue('totalPrice', value)}
        onBlur={() => void form.trigger('totalPrice')}
        error={form.formState.errors.totalPrice?.message}
        keyboardType="decimal-pad"
        editable={!unavailable && !pending && !saved}
        testID="purchase-price-input"
      />
      <TextField
        label={t.storeName}
        value={storeName}
        onChangeText={(value) => form.setValue('storeName', value)}
        testID="purchase-store-input"
      />
      <TextField
        label={t.purchaseNotes}
        value={notes}
        onChangeText={(value) => form.setValue('notes', value)}
        multiline
        testID="purchase-notes-input"
      />

      {!saved && !pending ? (
        <PrimaryButton
          label={failed ? t.retryPurchase : t.finalizePurchase}
          loading={submitting}
          onPress={form.handleSubmit(submit)}
          testID="save-purchase-button"
        />
      ) : null}

      <View className="mt-3">
        <PrimaryButton
          label={t.cancel}
          variant="secondary"
          onPress={() => router.back()}
          testID="purchase-cancel-button"
        />
      </View>
    </Screen>
  );
}

export default function PurchaseScreen() {
  const t = useStrings();
  const params = useLocalSearchParams<{ listId?: string | string[]; itemId?: string | string[] }>();
  const listId = paramValue(params.listId);
  const itemId = paramValue(params.itemId);
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const uid = useSessionStore((state) => state.session?.uid ?? '');
  const role = useSessionStore((state) => state.session?.role ?? null);
  const { list, items, loading: listLoading, error: listError } = useListDetails(householdId, listId);
  const { products, loading: productsLoading } = useProducts(householdId);
  const { intents, loading: intentsLoading } = usePurchaseIntents(householdId, itemId);
  const { categories } = useCategories(householdId);

  if (!householdId || !listId || !itemId) {
    return <Screen><BackToHomeButton /><StatePanel kind="error" title={t.somethingWrong} message={t.setupRequired} /></Screen>;
  }
  if (listLoading || productsLoading || intentsLoading) {
    return <Screen><BackToHomeButton /><StatePanel kind="loading" title={t.loading} /></Screen>;
  }
  if (listError || !list) {
    return <Screen><BackToHomeButton /><StatePanel kind="error" title={t.somethingWrong} message={listError ?? t.somethingWrong} /></Screen>;
  }

  const item = items.find((entry) => entry.id === itemId);
  if (!item) {
    return <Screen><BackToHomeButton /><StatePanel kind="error" title={t.somethingWrong} message={t.noItems} /></Screen>;
  }
  if (role !== 'admin') {
    return <Screen><BackToHomeButton /><StatePanel kind="error" title={t.adminOnly} message={t.adminOnly} /></Screen>;
  }
  if (!canFinalizePurchase(role, list.status, item.status)) {
    const recorded = item.status !== 'pending' && intents.some((intent) => intent.status === 'processed');
    if (recorded) {
      return (
        <Screen>
          <StatePanel kind="neutral" title={t.purchaseRecorded} message={t.purchaseRecordedHint} />
        </Screen>
      );
    }
    const message = item.status !== 'pending' ? t.alreadyFinalized : t.listLocked;
    return <Screen><BackToHomeButton /><StatePanel kind="error" title={t.somethingWrong} message={message} /></Screen>;
  }

  const product = products.find((entry) => entry.id === item.productId);
  const category = categories.find((entry) => entry.id === item.categoryId);
  return (
    <PurchaseForm
      key={item.id}
      householdId={householdId}
      uid={uid}
      role={role}
      list={list}
      item={item}
      product={product}
      categoryLabel={category ? categoryName(category) : undefined}
      intents={intents}
    />
  );
}
