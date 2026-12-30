import { useState } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useForm, useWatch } from 'react-hook-form';
import { AppText, BackToHomeButton, Card, PrimaryButton, Screen, ScreenHeader, SegmentedControl, StatePanel, TextField } from '@/components/common';
import { NoteImagesPicker } from '@/components/notes';
import { useCategories } from '@/features/categories/useCategories';
import { categoryName } from '@/features/categories/repository';
import { useNoteImageDrafts } from '@/features/notes/useNoteImageDrafts';
import {
  canEditPurchase,
  canFinalizePurchase,
} from '@/features/purchases/purchasePolicy';
import { createPurchaseIntent, updatePurchase } from '@/features/purchases/repository';
import { useItemPurchase } from '@/features/purchases/useItemPurchase';
import { usePurchaseIntents } from '@/features/purchases/usePurchaseIntents';
import { useProducts } from '@/features/products/useProducts';
import { useListDetails } from '@/features/shopping-lists/useListDetails';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import { useFieldError } from '@/hooks/useFieldError';
import { friendlyError } from '@/services/errors';
import { deleteNoteImageFiles } from '@/services/local/noteImages';
import { unitLabel } from '@/constants/units';
import { noteImagesOf, type NoteMode } from '@/utils/noteImages';
import type {
  Category,
  Product,
  Purchase,
  PurchaseIntent,
  PurchaseOutcome,
  ShoppingListItem,
  ShoppingList,
  UserRole,
} from '@/types';
import { formatMoney, fromMinor, lineTotalMinor, toMinor } from '@/utils/money';
import { goBackTo } from '@/utils/navigation';
import { paramValue } from '@/utils/params';
import {
  purchaseFormSchema,
  type PurchaseFormInput,
  type PurchaseFormValues,
} from '@/utils/validation';
import { usePreferencesStore } from '@/store/preferences';
import { useSessionStore } from '@/store/session';

const OUTCOMES: readonly PurchaseOutcome[] = ['purchased', 'partially_purchased', 'unavailable'];

const NOTE_MODES: readonly {
  value: NoteMode;
  icon: 'document-text-outline' | 'image-outline';
}[] = [
  { value: 'text', icon: 'document-text-outline' },
  { value: 'image', icon: 'image-outline' },
];

function parseMoneyInput(value: string): number | undefined {
  const trimmed = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) return undefined;
  return toMinor(trimmed);
}

function moneyText(minor: number | undefined): string {
  return minor === undefined ? '' : fromMinor(minor).toFixed(2);
}

interface PurchaseFormProps {
  householdId: string;
  uid: string;
  list: ShoppingList;
  item: ShoppingListItem;
  product?: Product;
  categoryLabel?: string;
  intents: PurchaseIntent[];
  existingPurchase?: Purchase | null;
}

function PurchaseForm({
  householdId,
  uid,
  list,
  item,
  product,
  categoryLabel,
  intents,
  existingPurchase,
}: PurchaseFormProps) {
  const t = useStrings();
  const fieldError = useFieldError();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const currency = usePreferencesStore((state) => state.currency);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noteMode, setNoteMode] = useState<NoteMode>(() =>
    noteImagesOf(existingPurchase).length > 0 ? 'image' : 'text',
  );
  const imageDrafts = useNoteImageDrafts(noteImagesOf(existingPurchase));
  const editing = Boolean(existingPurchase);

  // The price typed while planning is the best guess for the unit price, and it
  // used to stop at the list row and never reach this form.
  const expectedTotalMinor = editing ? undefined : item.expectedPriceMinor;
  const expectedUnitPriceMinor =
    expectedTotalMinor !== undefined && item.quantity > 0
      ? Math.round(expectedTotalMinor / item.quantity)
      : undefined;
  const lastUnitPriceMinor =
    existingPurchase?.unitPriceMinor ?? product?.lastKnownPriceMinor ?? expectedUnitPriceMinor;
  const defaultQuantity = editing ? existingPurchase?.quantity ?? item.quantity : item.quantity;

  const form = useForm<PurchaseFormInput, unknown, PurchaseFormValues>({
    resolver: zodResolver(purchaseFormSchema),
    defaultValues: {
      outcome: existingPurchase?.outcome ?? 'purchased',
      quantity: String(defaultQuantity),
      unitPrice: moneyText(lastUnitPriceMinor),
      storeName: existingPurchase?.storeName ?? '',
      notes: existingPurchase?.notes ?? '',
    },
  });
  const outcome = useWatch({ control: form.control, name: 'outcome' }) ?? 'purchased';
  const quantity = useWatch({ control: form.control, name: 'quantity' }) ?? '';
  const unitPrice = useWatch({ control: form.control, name: 'unitPrice' }) ?? '';
  const storeName = useWatch({ control: form.control, name: 'storeName' }) ?? '';
  const notes = useWatch({ control: form.control, name: 'notes' }) ?? '';

  const failed = intents.find((intent) => intent.status === 'failed');
  const unavailable = !editing && outcome === 'unavailable';

  const unitPriceValue = parseMoneyInput(unitPrice);
  const quantityValue = Number(quantity);
  const totalMinor = unitPriceValue !== undefined && Number.isFinite(quantityValue)
    ? lineTotalMinor(unitPriceValue, quantityValue)
    : 0;

  const chooseOutcome = (value: PurchaseOutcome) => {
    form.setValue('outcome', value);
    if (value === 'unavailable') {
      form.setValue('quantity', '0');
      form.setValue('unitPrice', '0');
      return;
    }
    if (form.getValues('quantity') === '0') form.setValue('quantity', String(item.quantity));
    if (form.getValues('unitPrice') === '0') {
      form.setValue('unitPrice', moneyText(lastUnitPriceMinor));
    }
  };

  const submit = async (values: PurchaseFormValues) => {
    setSubmitting(true);
    setError(null);
    const imageNote = noteMode === 'image';
    const submittedValues = imageNote ? { ...values, notes: undefined } : values;
    const noteImages = imageNote ? imageDrafts.images : [];
    try {
      if (editing) {
        const { removedNoteImageFiles } = await updatePurchase(householdId, uid, {
          listId: list.id,
          item,
          values: submittedValues,
          noteImages,
        });
        if (removedNoteImageFiles.length > 0) deleteNoteImageFiles(removedNoteImageFiles);
      } else {
        await createPurchaseIntent(householdId, uid, {
          listId: list.id,
          item,
          values: submittedValues,
          noteImages,
        });
      }
      if (imageNote) imageDrafts.commit();
      else imageDrafts.discard();
      goBackTo({ pathname: '/list/[id]', params: { id: list.id } });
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
    <Screen
      testID="purchase-screen"
      footer={
        <View className="flex-row gap-2">
          <View className="flex-1">
            <PrimaryButton
              label={t.cancel}
              variant="secondary"
              onPress={() => goBackTo({ pathname: '/list/[id]', params: { id: list.id } })}
              testID="purchase-cancel-button"
            />
          </View>
          <View className="flex-1">
            <PrimaryButton
              label={failed ? t.retryPurchase : editing ? t.save : t.finalizePurchase}
              icon={failed ? 'refresh-outline' : 'checkmark'}
              loading={submitting}
              onPress={form.handleSubmit(submit)}
              testID="save-purchase-button"
            />
          </View>
        </View>
      }
    >
      <BackToHomeButton />
      <ScreenHeader
        title={editing ? t.editPurchase : t.finalizePurchase}
        subtitle={`${item.productNameSnapshot}${categoryLabel ? ` · ${categoryLabel}` : ''}`}
        eyebrow={t.shoppingLists}
      />

      {error ? <StatePanel kind="error" title={t.somethingWrong} message={error} className="mb-4" /> : null}
      {failed ? (
        <StatePanel kind="error" title={t.purchaseFailed} message={failed.error ?? t.saveError} className="mb-4" />
      ) : null}

      <Card className="mb-5">
        <View className="flex-row items-center justify-between gap-3">
          <AppText variant="caption" muted>{t.requestedQuantity}</AppText>
          <AppText variant="caption" className="shrink-0 font-medium">
            {`${item.quantity} ${unitLabel(item.unit, item.customUnit, language)}`}
          </AppText>
        </View>
        {editing ? (
          <View className="mt-2 flex-row items-center justify-between gap-3">
            <AppText variant="caption" muted>{t.status}</AppText>
            <AppText variant="caption" className="shrink-0">
              {outcomeLabel(existingPurchase?.outcome ?? 'purchased')}
            </AppText>
          </View>
        ) : null}
      </Card>

      {editing ? null : (
        <>
          <AppText variant="caption" muted className="mb-2">{t.chooseOutcome}</AppText>
          <SegmentedControl
            value={outcome}
            options={OUTCOMES.map((value) => ({
              value,
              label: outcomeLabel(value),
              color:
                value === 'unavailable'
                  ? palette.textMuted
                  : value === 'partially_purchased'
                    ? palette.warning
                    : palette.success,
            }))}
            onChange={chooseOutcome}
            testID="purchase-outcome-picker"
          />
        </>
      )}

      <View className="flex-row gap-3">
        <View className="flex-1">
          <TextField
            label={t.purchasedQuantity}
            value={quantity}
            onChangeText={(value) => form.setValue('quantity', value)}
            onBlur={() => void form.trigger('quantity')}
            error={fieldError(form.formState.errors.quantity?.message)}
            keyboardType="decimal-pad"
            editable={!unavailable}
            testID="purchase-quantity-input"
          />
        </View>
        <View className="flex-1">
          <TextField
            label={t.unitPrice}
            value={unitPrice}
            onChangeText={(value) => form.setValue('unitPrice', value)}
            onBlur={() => void form.trigger('unitPrice')}
            error={fieldError(form.formState.errors.unitPrice?.message)}
            keyboardType="decimal-pad"
            editable={!unavailable}
            testID="purchase-unit-price-input"
          />
        </View>
      </View>
      <AppText variant="caption" muted className="-mt-2 mb-4">
        {t.unitPriceHint}
      </AppText>

      <Card variant="accent" className="mb-5" testID="purchase-total">
        <View className="flex-row items-center justify-between gap-3">
          <AppText variant="caption" muted>{t.priceTimesQuantity}</AppText>
          <AppText variant="caption" muted className="shrink-0">
            {`${unitPriceValue === undefined ? '—' : formatMoney(unitPriceValue, currency)} × ${quantity || '—'}`}
          </AppText>
        </View>
        <View className="mt-2 flex-row items-center justify-between gap-3">
          <AppText variant="heading" className="text-[16px]">{t.purchaseTotal}</AppText>
          <AppText variant="title" className="shrink-0 text-[24px]" numberOfLines={1}>
            {formatMoney(totalMinor, currency)}
          </AppText>
        </View>
        {expectedTotalMinor !== undefined && totalMinor !== expectedTotalMinor ? (
          <View className="mt-2 flex-row items-center justify-between gap-3">
            <AppText variant="caption" muted>{t.expectedTotal}</AppText>
            <AppText variant="caption" className="shrink-0">
              {formatMoney(expectedTotalMinor, currency)}
            </AppText>
          </View>
        ) : null}
      </Card>

      <TextField
        label={t.storeName}
        value={storeName}
        onChangeText={(value) => form.setValue('storeName', value)}
        testID="purchase-store-input"
      />
      <View className="mb-4 items-start">
        <SegmentedControl
          value={noteMode}
          options={NOTE_MODES.map((mode) => ({
            value: mode.value,
            label: mode.value === 'text' ? t.noteText : t.noteImage,
            icon: mode.icon,
          }))}
          onChange={setNoteMode}
          className=""
          scrollable={false}
          size="sm"
          testID="purchase-note-mode-picker"
        />
      </View>
      {noteMode === 'image' ? (
        <View className="mb-4">
          <NoteImagesPicker
            images={imageDrafts.images}
            onAdd={imageDrafts.add}
            onRemove={imageDrafts.remove}
            busy={imageDrafts.busy}
            error={imageDrafts.error}
            available={imageDrafts.available}
            testID="purchase-note-images-picker"
          />
        </View>
      ) : (
        <TextField
          label={t.purchaseNotes}
          value={notes}
          onChangeText={(value) => form.setValue('notes', value)}
          multiline
          testID="purchase-notes-input"
        />
      )}

    </Screen>
  );
}

interface PurchaseRouteProps {
  householdId: string;
  uid: string;
  role: UserRole | null;
  list: ShoppingList;
  item: ShoppingListItem;
  intents: PurchaseIntent[];
  purchase: Purchase | null;
  purchaseLoading: boolean;
  products: Product[];
  categories: Category[];
}

function PurchaseRoute({
  householdId,
  uid,
  role,
  list,
  item,
  intents,
  purchase,
  purchaseLoading,
  products,
  categories,
}: PurchaseRouteProps) {
  const t = useStrings();
  const language = useLanguage();
  // Finalizing a new purchase flips the item status to "purchased"; latch the
  // mode on entry so the confirmation never turns into the edit flow.
  const [editing] = useState(() =>
    item.status === 'purchased' || item.status === 'partially_purchased',
  );
  const allowed = canFinalizePurchase(role, list.status, item.status)
    || canEditPurchase(role, list.status, item.status);

  if (!allowed) {
    if (item.status === 'unavailable') {
      return <Screen><BackToHomeButton /><StatePanel kind="neutral" title={t.unavailable} message={t.purchaseRecordedHint} /></Screen>;
    }
    if (role !== 'admin') {
      return <Screen><BackToHomeButton /><StatePanel kind="error" title={t.adminOnly} message={t.adminOnly} /></Screen>;
    }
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

  if (editing && purchaseLoading) {
    return <Screen><BackToHomeButton /><StatePanel kind="loading" title={t.loading} /></Screen>;
  }
  if (editing && !purchase) {
    return <Screen><BackToHomeButton /><StatePanel kind="error" title={t.somethingWrong} message={t.purchaseRecordedHint} /></Screen>;
  }

  const product = products.find((entry) => entry.id === item.productId);
  const category = categories.find((entry) => entry.id === item.categoryId);
  return (
    <PurchaseForm
      key={item.id}
      householdId={householdId}
      uid={uid}
      list={list}
      item={item}
      product={product}
      categoryLabel={category ? categoryName(category, language) : undefined}
      intents={intents}
      existingPurchase={editing ? purchase : null}
    />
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
  const { purchase, loading: purchaseLoading } = useItemPurchase(householdId, itemId);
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

  return (
    <PurchaseRoute
      key={item.id}
      householdId={householdId}
      uid={uid}
      role={role}
      list={list}
      item={item}
      intents={intents}
      purchase={purchase}
      purchaseLoading={purchaseLoading}
      products={products}
      categories={categories}
    />
  );
}
